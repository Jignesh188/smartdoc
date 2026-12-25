"""Optional async Redis cache with fail-open circuit breaker.

Security guarantees:
- Keys are strictly namespaced with REDIS_KEY_PREFIX.
- Use `hash_id()` for sensitive identifiers (JTIs, emails, IP addresses).
- Never store passwords, password hashes, JWT tokens, or raw PDF originals in Redis.
- If REDIS_URL is unset, the `redis` package is absent, or Redis is unreachable,
  every operation fails open safely so MongoDB remains the source of truth.
"""
from __future__ import annotations

import hashlib
import json
import time
from typing import Any, Optional

from app.core.config import get_settings
from app.core.logger import get_logger

logger = get_logger("redis_cache")

_CIRCUIT_COOLDOWN_SECONDS = 30.0

_INCR_EXPIRE_LUA = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return current
"""

_DECR_IF_POS_LUA = """
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
if current > 0 then
  return redis.call('DECR', KEYS[1])
end
return 0
"""


def hash_id(value: str) -> str:
    """Return a SHA-256 hex digest for sensitive identifiers used in Redis keys."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


class RedisCacheManager:
    """Lazy, fail-open async Redis manager using a single binary connection pool."""

    def __init__(self) -> None:
        self._client: Any = None
        self._retry_after: float = 0.0
        self._disabled_logged: bool = False

    def is_configured(self) -> bool:
        settings = get_settings()
        return bool(settings.REDIS_ENABLED and settings.REDIS_URL.strip())

    def key(self, *parts: str) -> str:
        prefix = get_settings().REDIS_KEY_PREFIX.strip(":") or "smartdoc:v1"
        return ":".join((prefix, *(str(p).strip(":") for p in parts)))

    def _in_cooldown(self) -> bool:
        return time.monotonic() < self._retry_after

    def _trip_circuit(self, exc: Exception) -> None:
        self._retry_after = time.monotonic() + _CIRCUIT_COOLDOWN_SECONDS
        logger.warning(
            "Redis unavailable (%s); falling back to MongoDB for %.0fs",
            type(exc).__name__,
            _CIRCUIT_COOLDOWN_SECONDS,
        )

    async def connect(self) -> Any:
        if not self.is_configured():
            return None
        if self._in_cooldown():
            return None
        if self._client is not None:
            return self._client
        try:
            import redis.asyncio as redis_async
        except ImportError:
            if not self._disabled_logged:
                self._disabled_logged = True
                logger.info("redis package not installed; Redis cache disabled.")
            self._retry_after = float("inf")
            return None

        settings = get_settings()
        try:
            client = redis_async.from_url(
                settings.REDIS_URL.strip(),
                decode_responses=False,
                socket_connect_timeout=2.0,
                socket_timeout=2.0,
                retry_on_timeout=False,
                health_check_interval=30,
            )
            await client.ping()
            self._client = client
            self._retry_after = 0.0
            logger.info("Connected to Redis cache.")
            return client
        except Exception as exc:
            self._trip_circuit(exc)
            return None

    async def _ready(self) -> Any:
        if self._client is not None and not self._in_cooldown():
            return self._client
        return await self.connect()

    async def get_bytes(self, key: str) -> Optional[bytes]:
        client = await self._ready()
        if client is None:
            return None
        try:
            data = await client.get(key)
            return bytes(data) if data is not None else None
        except Exception as exc:
            self._trip_circuit(exc)
            return None

    async def set_bytes(self, key: str, data: bytes, ttl_seconds: int) -> bool:
        if ttl_seconds <= 0:
            return False
        client = await self._ready()
        if client is None:
            return False
        try:
            await client.set(key, data, ex=int(ttl_seconds))
            return True
        except Exception as exc:
            self._trip_circuit(exc)
            return False

    async def get_json(self, key: str) -> Any:
        raw = await self.get_bytes(key)
        if raw is None:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            await self.delete(key)
            return None

    async def set_json(self, key: str, value: Any, ttl_seconds: int) -> bool:
        try:
            payload = json.dumps(value, default=str).encode("utf-8")
        except (TypeError, ValueError):
            return False
        return await self.set_bytes(key, payload, ttl_seconds)

    async def delete(self, *keys: str) -> None:
        valid = [k for k in keys if k]
        if not valid:
            return
        client = await self._ready()
        if client is None:
            return
        try:
            await client.delete(*valid)
        except Exception as exc:
            self._trip_circuit(exc)

    async def incr_with_ttl(self, key: str, ttl_seconds: int) -> Optional[int]:
        """Atomically increment a counter and set TTL when created. Returns None on outage."""
        client = await self._ready()
        if client is None:
            return None
        try:
            count = await client.eval(_INCR_EXPIRE_LUA, 1, key, int(ttl_seconds))
            return int(count)
        except Exception as exc:
            self._trip_circuit(exc)
            return None

    async def decr_if_positive(self, key: str) -> None:
        """Atomically decrement a counter only if it is currently > 0."""
        client = await self._ready()
        if client is None:
            return
        try:
            await client.eval(_DECR_IF_POS_LUA, 1, key)
        except Exception as exc:
            self._trip_circuit(exc)

    async def ping(self) -> bool:
        client = await self._ready()
        if client is None:
            return False
        try:
            return bool(await client.ping())
        except Exception as exc:
            self._trip_circuit(exc)
            return False

    async def close(self) -> None:
        if self._client is not None:
            try:
                await self._client.aclose()
            except Exception:
                pass
            self._client = None


redis_cache = RedisCacheManager()
