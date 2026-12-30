"""Google Identity Services popup credentials, independent of SmartDoc session JWTs."""
import asyncio
import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import HTTPException, Request, Response
from jwt.exceptions import PyJWKClientConnectionError
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.models.collections import Collections
from app.models.schemas import EmailRequest

_keys = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs", timeout=6)
_cookie = "smartdoc_google_browser"
_expired = "Google sign-in expired. Please continue with Google again."


class GoogleLogin(BaseModel):
    credential: str = Field(min_length=1, max_length=8192, repr=False)
    nonce: str = Field(pattern=r"^[a-zA-Z0-9_-]{43}$")
    password: str | None = Field(default=None, max_length=128, repr=False)


def client_id() -> str:
    value = get_settings().GOOGLE_CLIENT_ID.strip()
    if not value.endswith(".apps.googleusercontent.com"):
        raise HTTPException(503, "Google sign-in is not configured.")
    return value


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


async def issue_challenge(request: Request, response: Response) -> dict[str, str]:
    audience = client_id()
    browser = request.cookies.get(_cookie, "")
    if not re.fullmatch(r"[a-zA-Z0-9_-]{43}", browser):
        browser = secrets.token_urlsafe(32)
    # One cookie can bind several independent tabs to their own one-time nonces.
    response.set_cookie(_cookie, browser, max_age=1800, path="/api/v1/auth/google",
                        secure=get_settings().secure_cookies, httponly=True, samesite="lax")
    nonce = secrets.token_urlsafe(32)
    await mongo_manager.db[Collections.GOOGLE_CHALLENGES].insert_one({
        "_id": _digest(nonce), "browser": _digest(browser),
        "expires_at": datetime.now(timezone.utc) + timedelta(minutes=15),
    })
    return {"nonce": nonce, "client_id": audience}


def challenge_filter(payload: GoogleLogin, request: Request) -> dict:
    return {"_id": _digest(payload.nonce), "browser": _digest(request.cookies.get(_cookie, "")),
            "expires_at": {"$gt": datetime.now(timezone.utc)}}


async def consume_challenge(payload: GoogleLogin, request: Request) -> None:
    result = await mongo_manager.db[Collections.GOOGLE_CHALLENGES].delete_one(challenge_filter(payload, request))
    if not result.deleted_count:
        raise HTTPException(401, _expired)


def _verify(payload: GoogleLogin, audience: str) -> dict:
    header = jwt.get_unverified_header(payload.credential)
    if header.get("alg") != "RS256" or not isinstance(header.get("kid"), str) or not header["kid"]:
        raise ValueError()
    key = _keys.get_signing_key(header["kid"])
    claims = jwt.decode(
        payload.credential, key.key, algorithms=["RS256"], audience=audience,
        issuer=["accounts.google.com", "https://accounts.google.com"],
        options={"require": ["exp", "iat", "sub", "iss", "aud", "nonce", "email", "email_verified"],
                 "strict_aud": True},
    )
    presenter = claims.get("azp", audience)
    android = get_settings().GOOGLE_ANDROID_CLIENT_ID.strip()
    if (claims["nonce"] != payload.nonce or (presenter != audience and (not android or presenter != android))
            or claims["email_verified"] is not True or not isinstance(claims["email"], str)
            or not isinstance(claims["sub"], str) or not 1 <= len(claims["sub"].strip()) <= 255):
        raise ValueError()
    claims["email"] = EmailRequest.normalize_email(claims["email"])
    if not 5 <= len(claims["email"]) <= 160:
        raise ValueError()
    return claims


async def verify_google(payload: GoogleLogin, request: Request) -> dict:
    audience = client_id()
    if not await mongo_manager.db[Collections.GOOGLE_CHALLENGES].find_one(
        challenge_filter(payload, request), {"_id": 1}
    ):
        raise HTTPException(401, _expired)
    try:
        return await asyncio.to_thread(_verify, payload, audience)
    except PyJWKClientConnectionError:
        raise HTTPException(503, "Google verification unavailable. Please retry.") from None
    except (jwt.PyJWTError, ValueError, TypeError, OverflowError):
        raise HTTPException(401, "Google could not verify this sign-in. Please try again.") from None
