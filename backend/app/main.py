from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager

from pymongo.errors import AutoReconnect, ExecutionTimeout

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.logger import RequestLogMiddleware, get_logger, setup_logging
from app.core.redis_cache import redis_cache

logger = get_logger("main")


@asynccontextmanager
async def lifespan(_: FastAPI):
    setup_logging()
    logger.info("Starting SmartDoc Backend...")
    results = await asyncio.gather(mongo_manager.connect(), redis_cache.connect(), return_exceptions=True)
    for service, result in zip(("MongoDB", "Redis"), results):
        if isinstance(result, Exception):
            logger.warning("%s initialization failed: %s", service, type(result).__name__)
    from app.services.pdf_jobs import recover_loop
    from app.services.caption_recovery import run, sweep_loop
    uploads = asyncio.create_task(recover_loop(), name="pdf-upload-recovery")
    sweeper = asyncio.create_task(sweep_loop(), name="source-cleanup")
    worker = asyncio.create_task(run(), name="pdf-caption-recovery")
    try:
        yield
    finally:
        uploads.cancel()
        worker.cancel()
        sweeper.cancel()
        await asyncio.gather(worker, sweeper, uploads, return_exceptions=True)
        await redis_cache.close()
        await mongo_manager.close()
    logger.info("SmartDoc Backend stopped.")


def create_app() -> FastAPI:
    settings = get_settings()
    is_prod = settings.is_production
    app = FastAPI(
        title="SmartDoc Multimodal RAG API",
        version="1.0.0",
        description="Multimodal PDF RAG backend using FastAPI, LangChain, Groq, Google Gemini vision, Google Gemini embeddings, MongoDB Atlas, and Pinecone.",
        lifespan=lifespan,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        # Validation errors may include the entire request, including credentials.
        details = [
            {key: error[key] for key in ("loc", "type", "msg")}
            for error in exc.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": details})

    @app.middleware("http")
    async def handle_request_errors(request: Request, call_next):
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            site = request.headers.get("sec-fetch-site")
            # A browser sets Fetch Metadata even when a service proxy rewrites Host.
            if origin:
                trusted = origin in settings.cors_origins_list or origin == str(request.base_url).rstrip("/")
                if not trusted and (site != "same-origin" or origin == "null"):
                    return JSONResponse(status_code=403, content={"detail": "Untrusted request origin."})
            elif site and site != "same-origin":
                return JSONResponse(status_code=403, content={"detail": "Missing request origin."})
        # Catch failures before the ASGI server logs a raw provider traceback.
        try:
            response = await call_next(request)
            if request.url.path.startswith("/api/v1/"):
                response.headers["Cache-Control"] = "private, no-store, no-transform"
            return response
        except Exception as exc:
            route = request.scope.get("route")
            logger.error("Request failed on %s %s (%s)", request.method,
                         getattr(route, "path", "unknown"), type(exc).__name__)
            if isinstance(exc, (AutoReconnect, ExecutionTimeout)) and request.url.path == "/api/v1/sources/upload":
                return JSONResponse(status_code=503,
                                    content={"detail": "Document storage is temporarily unavailable."})
            return JSONResponse(
                status_code=500,
                content={"detail": "An unexpected error occurred. Please try again."},
            )

    app.add_middleware(RequestLogMiddleware)
    app.include_router(api_router)

    return app


app = create_app()
