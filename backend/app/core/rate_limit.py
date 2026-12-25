from __future__ import annotations

import hashlib
import ipaddress
import os
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, status
from pymongo import ReturnDocument

from app.core.database import mongo_manager
from app.core.redis_cache import redis_cache
from app.models.collections import Collections


def _extract_client_ip(request: Request) -> str:
    if os.getenv("VERCEL"):
        forwarded = request.headers.get("x-vercel-forwarded-for", "").split(",")[0].strip()
        try:
            return str(ipaddress.ip_address(forwarded))
        except ValueError:
            pass
    from app.core.config import get_settings
    proxy_header = get_settings().TRUSTED_PROXY_HEADER.strip().lower()
    if proxy_header:
        forwarded = request.headers.get(proxy_header, "").split(",")[0].strip()
        try:
            return str(ipaddress.ip_address(forwarded))
        except ValueError:
            pass
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


async def enforce_rate_limit(
    scope: str,
    identifier: str,
    max_requests: int,
    window_seconds: int = 60,
) -> str:
    """
    MongoDB-backed fixed-window rate limiter (shared across workers).
    """
    now = datetime.now(timezone.utc)
    bucket = int(now.timestamp() // window_seconds)
    digest = hashlib.sha256(identifier.encode()).hexdigest() if scope.startswith("auth_") or scope.endswith("_ip") else identifier
    key = f"{scope}:{digest}:{bucket}"
    ttl = window_seconds + 5

    # Fast path: atomic Redis INCR + EXPIRE (avoids MongoDB write load).
    redis_key = redis_cache.key("rl", key)
    redis_count = await redis_cache.incr_with_ttl(redis_key, ttl)
    if redis_count is not None:
        if redis_count > max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait a moment and try again.",
            )
        return f"redis:{redis_key}"

    expires_at = now + timedelta(seconds=ttl)

    try:
        db = await mongo_manager.connect() if scope.startswith("auth_") else mongo_manager.db
        doc = await db[Collections.RATE_LIMITS].find_one_and_update(
            {"_id": key},
            {
                "$inc": {"count": 1},
                "$setOnInsert": {"expires_at": expires_at, "created_at": now},
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        if not doc or "count" not in doc:
            raise RuntimeError("Missing rate limit counter")
        if int(doc["count"]) > max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait a moment and try again.",
            )
        return key
    except HTTPException:
        raise
    except Exception:
        if scope.startswith("auth_"):
            raise HTTPException(503, "Sign-in protection unavailable. Please retry.") from None
        raise HTTPException(503, "Request limits unavailable. Please retry.") from None


async def refund_rate_limits(keys: list[str]) -> None:
    """Decrement rate-limit counters (Redis or MongoDB) after a successful sign-in."""
    mongo_keys: list[str] = []
    for k in keys:
        if not k:
            continue
        if k.startswith("redis:"):
            await redis_cache.decr_if_positive(k.removeprefix("redis:"))
        else:
            mongo_keys.append(k)
    if mongo_keys:
        db = mongo_manager.db
        await db[Collections.RATE_LIMITS].update_many(
            {"_id": {"$in": mongo_keys}, "count": {"$gt": 0}},
            {"$inc": {"count": -1}},
        )


async def rate_limit_ip(request: Request, scope: str, max_requests: int, window_seconds: int = 60) -> str:
    return await enforce_rate_limit(scope, _extract_client_ip(request), max_requests, window_seconds)
