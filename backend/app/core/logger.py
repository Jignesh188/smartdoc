from __future__ import annotations

import logging
import sys
import time
import uuid
from contextvars import ContextVar

from logging.handlers import RotatingFileHandler
from pathlib import Path

from starlette.datastructures import MutableHeaders

from app.core.config import get_settings


request_id = ContextVar("request_id", default="-")


class RequestContext(logging.Filter):
    def filter(self, record):
        record.request_id = request_id.get()
        return True


class RequestLogMiddleware:
    """Trace full ASGI requests, including streaming responses, without logging user input."""

    def __init__(self, app):
        self.app = app
        self.logger = get_logger("http")

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        token = request_id.set(uuid.uuid4().hex[:12])
        start = time.monotonic()
        status = 500

        async def trace_response(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                MutableHeaders(scope=message)["X-Request-ID"] = request_id.get()
            await send(message)

        try:
            self.logger.info("Request started method=%s", scope["method"])
            await self.app(scope, receive, trace_response)
        except BaseException as exc:
            self.logger.warning("Request interrupted error=%s", type(exc).__name__)
            raise
        finally:
            route = scope.get("route")
            log = self.logger.warning if status >= 400 else self.logger.info
            log("Request finished method=%s route=%s status=%d elapsed_ms=%.1f",
                scope["method"], getattr(route, "path", "unmatched"), status,
                (time.monotonic() - start) * 1000)
            request_id.reset(token)


def setup_logging() -> logging.Logger:
    """Configure simple, readable console and file logging for SmartDoc."""
    settings = get_settings()
    root_logger = logging.getLogger("smartdoc")
    if root_logger.handlers:
        return root_logger

    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    root_logger.setLevel(level)
    root_logger.propagate = False

    formatter = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-7s | %(name)s | request=%(request_id)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(level)
    console_handler.addFilter(RequestContext())
    console_handler.setFormatter(formatter)
    root_logger.addHandler(console_handler)

    try:
        log_dir = Path(settings.LOG_DIR)
        log_dir.mkdir(parents=True, exist_ok=True)
        log_file = log_dir / "smartdoc.log"
        file_handler = RotatingFileHandler(
            filename=str(log_file),
            maxBytes=10 * 1024 * 1024,
            backupCount=3,
            encoding="utf-8",
        )
        file_handler.setLevel(level)
        file_handler.addFilter(RequestContext())
        file_handler.setFormatter(formatter)
        root_logger.addHandler(file_handler)
    except OSError:
        # Read-only serverless filesystem fallback: console logging only
        pass

    return root_logger


def get_logger(name: str) -> logging.Logger:
    setup_logging()
    return logging.getLogger(f"smartdoc.{name}")
