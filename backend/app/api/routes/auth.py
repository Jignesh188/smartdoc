from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.services.pdf_storage import delete_workspace_data
from app.core.database import mongo_manager
from app.core.google_identity import GoogleLogin, consume_challenge, issue_challenge, verify_google
from app.core.logger import get_logger
from app.core.rate_limit import enforce_rate_limit, rate_limit_ip, refund_rate_limits
from app.core.security import (
    clear_auth_cookie,
    create_auth_session,
    get_current_user,
    hash_password,
    refresh_auth_session,
    revoke_auth_session,
    set_auth_cookie,
    verify_password,
)
from app.core.vector_store import pinecone_manager
from app.models.collections import Collections
from app.models.schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut

logger = get_logger("auth_route")
router = APIRouter(prefix="/auth", tags=["Authentication"])


def _to_user_out(doc: dict[str, Any]) -> UserOut:
    return UserOut(
        id=doc["_id"],
        email=doc["email"],
        full_name=doc["full_name"],
        preferred_language=doc.get("preferred_language", "auto"),
        created_at=doc["created_at"],
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, request: Request, response: Response) -> AuthResponse:
    await rate_limit_ip(request, "auth_register", max_requests=10, window_seconds=60)
    await enforce_rate_limit("auth_register_acct", payload.email, max_requests=10)
    now = datetime.now(timezone.utc)
    user_id = f"usr_{uuid.uuid4().hex[:16]}"
    password_hash = await asyncio.to_thread(hash_password, payload.password)

    user_doc = {
        "_id": user_id,
        "email": payload.email,
        "full_name": payload.full_name,
        "password_hash": password_hash,
        "role": "user",
        "is_active": True,
        "preferred_language": "auto",
        "last_login_at": now,
        "created_at": now,
        "updated_at": now,
    }

    return await _provision_account(user_doc, response)


async def _provision_account(user_doc: dict[str, Any], response: Response) -> AuthResponse:
    db = mongo_manager.db
    user_id = user_doc["_id"]
    now = user_doc["created_at"]
    # Provision a dedicated default workspace & isolated Pinecone namespace for the user
    ws_id = f"ws_{uuid.uuid4().hex[:12]}"
    # Publish the account last so a provisioning failure cannot block a retry.
    # The unique email index decides concurrent registrations.
    try:
        # Wait for both writes before cleanup so neither can finish after a rollback.
        workspace_result, token = await asyncio.gather(
            db[Collections.WORKSPACES].insert_one(
                {
                    "_id": ws_id,
                    "user_id": user_id,
                    "name": "My Workspace",
                    "description": "Personal multimodal PDF knowledge base",
                    "pinecone_namespace": ws_id,
                    "is_default": True,
                    "created_at": now,
                    "updated_at": now,
                }
            ),
            create_auth_session(user_id=user_id, email=user_doc["email"]),
            return_exceptions=True,
        )
        for result in (workspace_result, token):
            if isinstance(result, BaseException):
                raise result
        await db[Collections.USERS].insert_one(user_doc)
    except Exception as exc:
        await db[Collections.AUTH_SESSIONS].delete_many({"user_id": user_id})
        await db[Collections.WORKSPACES].delete_one({"_id": ws_id, "user_id": user_id})
        if isinstance(exc, DuplicateKeyError):
            raise HTTPException(409, "Unable to register. Try signing in instead.") from None
        raise

    logger.info("Registered new user user_id=%s workspace=%s", user_id, ws_id)
    set_auth_cookie(response, token)
    return AuthResponse(user=_to_user_out(user_doc))


@router.post("/google/challenge")
async def google_challenge(request: Request, response: Response) -> dict[str, str]:
    await rate_limit_ip(request, "auth_google_challenge", max_requests=45)
    return await issue_challenge(request, response)


@router.post("/google", response_model=AuthResponse)
async def google_login(payload: GoogleLogin, request: Request, response: Response) -> AuthResponse | JSONResponse:
    limits = [await rate_limit_ip(request, "auth_google", max_requests=20)]
    claims = await verify_google(payload, request)
    subject, email = claims["sub"], claims["email"]
    users = mongo_manager.db[Collections.USERS]
    # A verified Google subject is stable even when the Google email changes.
    user = await users.find_one({"google_sub": subject})
    if not user:
        user = await users.find_one({"email": email})
    now = datetime.now(timezone.utc)
    conflict = "Account changed or linked to another Google account. Please sign in again."
    if not user:
        if payload.password is not None:
            raise HTTPException(409, conflict)
        await consume_challenge(payload, request)
        name = claims.get("name")
        name = name.strip() if isinstance(name, str) else ""
        result = await _provision_account({
            "_id": f"usr_{uuid.uuid4().hex[:16]}",
            "email": email,
            "google_sub": subject,
            "full_name": (name or email.split("@")[0])[:80],
            "role": "user",
            "is_active": True,
            "preferred_language": "auto",
            "last_login_at": now,
            "created_at": now,
            "updated_at": now,
        }, response)
        await refund_rate_limits(limits)
        return result

    if not user.get("is_active", True):
        raise HTTPException(403, "This account has been deactivated.")
    guard = {"_id": user["_id"], "is_active": {"$ne": False}, "google_sub": subject}
    if user.get("google_sub") != subject:
        stored = user.get("password_hash")
        if "google_sub" in user or not stored:
            raise HTTPException(409, conflict)
        if payload.password is not None:
            limits.append(await enforce_rate_limit("auth_login_acct", email, max_requests=10, window_seconds=60))
        if (not payload.password or len(payload.password.encode()) > 72
                or not await asyncio.to_thread(verify_password, payload.password, stored)):
            return JSONResponse(status_code=409 if payload.password is None else 401, content={
                "link_required": True, "email": email,
                "detail": "Confirm your SmartDoc password." if payload.password is None else "Incorrect password.",
            })
        guard.update({"google_sub": {"$exists": False}, "email": email, "password_hash": stored})

    await consume_challenge(payload, request)
    try:
        user = await users.find_one_and_update(
            guard, {"$set": {"google_sub": subject, "last_login_at": now, "updated_at": now}},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        raise HTTPException(409, conflict) from None
    if not user:
        raise HTTPException(409, conflict)
    token = await create_auth_session(user_id=user["_id"], email=user["email"])
    await refund_rate_limits(limits)
    set_auth_cookie(response, token)
    return AuthResponse(user=_to_user_out(user))


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, request: Request, response: Response) -> AuthResponse:
    ip_key = await rate_limit_ip(request, "auth_login", max_requests=15, window_seconds=60)
    account_key = await enforce_rate_limit("auth_login_acct", payload.email, max_requests=10, window_seconds=60)
    db = mongo_manager.db
    user = await db[Collections.USERS].find_one({"email": payload.email})
    stored = user.get("password_hash") if user else None
    valid = await asyncio.to_thread(verify_password, payload.password, stored)
    if not user or not valid:
        logger.warning("Invalid login credentials")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.get("is_active", True):
        logger.warning("Blocked login for deactivated account")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    now = datetime.now(timezone.utc)
    await db[Collections.USERS].update_one(
        {"_id": user["_id"]},
        {"$set": {"last_login_at": now, "updated_at": now}},
    )

    # Only failed sign-ins count against the two login limits.
    await refund_rate_limits([ip_key, account_key])
    token = await create_auth_session(user_id=user["_id"], email=user["email"])
    logger.info("User signed in user_id=%s", user["_id"])
    set_auth_cookie(response, token)
    return AuthResponse(user=_to_user_out(user))


@router.post("/refresh", response_model=AuthResponse)
async def refresh_session(
    response: Response,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> AuthResponse:
    jti = str(current_user.get("_auth_jti", ""))
    token = await refresh_auth_session(
        jti=jti,
        user_id=current_user["_id"],
        email=current_user["email"],
    )
    set_auth_cookie(response, token)
    return AuthResponse(user=_to_user_out(current_user))


@router.post("/logout")
async def logout(
    response: Response,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    jti = str(current_user.get("_auth_jti", ""))
    await revoke_auth_session(jti, current_user["_id"])
    clear_auth_cookie(response)
    logger.info("User signed out user_id=%s", current_user["_id"])
    return {"status": "logged_out"}


@router.get("/session")
async def session_status(
    request: Request, profile: bool = False, workspaces: bool = False, compact: bool = False,
) -> dict[str, Any]:
    """The public landing page supports both visitors and signed-in users."""
    try:
        user = await get_current_user(request)
    except HTTPException as exc:
        if exc.status_code not in (401, 403):
            raise
        return {"authenticated": False}
    if profile:
        result = {"authenticated": True, "user": _to_user_out(user)}
        if workspaces and compact:
            from app.api.routes.workspaces import workspace_summaries
            result.update(await workspace_summaries(user))
        elif workspaces:
            from app.api.routes.workspaces import list_workspaces
            result["workspaces"] = await list_workspaces(limit=100, offset=0, current_user=user)
        return result
    return {"authenticated": True}


@router.delete("/me")
async def delete_my_account(
    response: Response,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    """Delete the authenticated user's account, workspaces, vectors, files, and chat history."""
    db = mongo_manager.db
    user_id = current_user["_id"]

    workspaces = await db[Collections.WORKSPACES].find(
        {"user_id": user_id}, {"pinecone_namespace": 1}
    ).to_list(length=None)
    await delete_workspace_data(user_id, delete_account=True)
    for ws in workspaces:
        ns = ws.get("pinecone_namespace")
        if ns:
            await pinecone_manager.delete_namespace(ns)

    jti = str(current_user.get("_auth_jti", ""))
    if jti:
        await revoke_auth_session(jti, user_id)
    logger.info("Deleted account and queued provider cleanup user_id=%s", user_id)
    clear_auth_cookie(response)
    return {"status": "deleted", "user_id": user_id}
