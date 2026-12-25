from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import HTTPException, Request, Response, status
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.redis_cache import hash_id, redis_cache
from app.models.collections import Collections

AUTH_COOKIE_NAME = "smartdoc_token"
_SESSION_CACHE_TTL_SECONDS = 60


def _session_cache_key(jti: str) -> str:
    return redis_cache.key("session", hash_id(jti))


def _sanitize_cached_user(user: dict[str, Any]) -> dict[str, Any]:
    """Strip secrets like password_hash before caching user session metadata in Redis."""
    created_at = user.get("created_at")
    return {
        "_id": user["_id"],
        "email": user["email"],
        "full_name": user["full_name"],
        "preferred_language": user.get("preferred_language", "auto"),
        "is_active": bool(user.get("is_active", True)),
        "created_at": created_at.isoformat() if isinstance(created_at, datetime) else created_at,
    }


def _restore_cached_user(data: dict[str, Any]) -> dict[str, Any] | None:
    if not isinstance(data, dict) or not data.get("_id") or not data.get("email"):
        return None
    created_at = data.get("created_at")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except ValueError:
            return None
    if not isinstance(created_at, datetime):
        return None
    return {**data, "created_at": created_at}


def set_auth_cookie(response: Response, token: str) -> None:
    """Attach the session JWT in an HttpOnly SameSite cookie for same-origin protection."""
    settings = get_settings()
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    """Remove the HttpOnly auth cookie on logout or account deletion."""
    settings = get_settings()
    response.delete_cookie(
        key=AUTH_COOKIE_NAME,
        httponly=True,
        secure=settings.secure_cookies,
        samesite="lax",
        path="/",
    )


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str | None) -> bool:
    try:
        if not hashed_password:
            # Spend the same bcrypt work for unknown accounts.
            hash_password(plain_password)
            return False
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, jti: str | None = None) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {
        "sub": user_id,
        "email": email,
        "jti": jti or f"jti_{uuid.uuid4().hex}",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


async def create_auth_session(user_id: str, email: str) -> str:
    """Create a tracked server-side auth session and return its signed JWT."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    jti = f"jti_{uuid.uuid4().hex}"

    db = mongo_manager.db
    await db[Collections.AUTH_SESSIONS].insert_one(
        {
            "_id": jti,
            "user_id": user_id,
            "revoked": False,
            "created_at": now,
            "expires_at": expires_at,
        }
    )
    return create_access_token(user_id=user_id, email=email, jti=jti)


async def revoke_auth_session(jti: str, user_id: str) -> None:
    """Revoke a server-side auth session immediately on logout."""
    if not jti:
        return
    await redis_cache.delete(_session_cache_key(jti))
    db = mongo_manager.db
    await db[Collections.AUTH_SESSIONS].update_one(
        {"_id": jti, "user_id": user_id},
        {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
    )


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        return jwt.decode(
            token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["exp", "iat", "sub", "jti"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc


async def refresh_auth_session(jti: str, user_id: str, email: str) -> str:
    """Rotate the expiration window on an active server-side session and return a fresh JWT."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    db = mongo_manager.db
    updated = await db[Collections.AUTH_SESSIONS].find_one_and_update(
        {"_id": jti, "user_id": user_id, "revoked": False, "expires_at": {"$gt": now}},
        {"$set": {"expires_at": expires_at, "refreshed_at": now}},
    )
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired or been signed out.",
        )
    await redis_cache.delete(_session_cache_key(jti))
    return create_access_token(user_id=user_id, email=email, jti=jti)


async def get_current_user(request: Request) -> dict[str, Any]:
    token = request.cookies.get(AUTH_COOKIE_NAME)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    payload = decode_access_token(token)
    user_id = payload.get("sub")
    jti = payload.get("jti")
    if not user_id or not jti:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication session.",
        )

    # Fast path: check Redis session cache (stores sanitized user only, never password_hash/JWT).
    cache_key = _session_cache_key(jti)
    cached_raw = await redis_cache.get_json(cache_key)
    if cached_raw is not None:
        cached_user = _restore_cached_user(cached_raw)
        if cached_user and cached_user["_id"] == user_id:
            if not cached_user.get("is_active", True):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This account has been deactivated.",
                )
            cached_user["_auth_jti"] = jti
            return cached_user

    try:
        db = await mongo_manager.connect()
    except PyMongoError:
        raise HTTPException(503, "Session verification unavailable. Please retry.") from None
    session_doc = await db[Collections.AUTH_SESSIONS].find_one(
        {
            "_id": jti, "user_id": user_id, "revoked": False,
            "expires_at": {"$gt": datetime.now(timezone.utc)},
        }
    )
    if not session_doc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired or been signed out.",
        )

    user = await db[Collections.USERS].find_one({"_id": user_id})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    remaining = int((session_doc["expires_at"] - datetime.now(timezone.utc)).total_seconds())
    ttl = min(_SESSION_CACHE_TTL_SECONDS, remaining)
    if ttl > 0:
        await redis_cache.set_json(cache_key, _sanitize_cached_user(user), ttl)

    user["_auth_jti"] = jti
    return user
