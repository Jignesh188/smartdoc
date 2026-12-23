"""Versioned API composition. Route modules own their resource prefixes."""
from fastapi import APIRouter

from app.api.routes import auth, chat, health, sources, workspaces

api_router = APIRouter(prefix="/api/v1")
for resource in (auth, health, workspaces, sources, chat):
    api_router.include_router(resource.router)
