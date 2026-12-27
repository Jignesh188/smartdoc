from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from fastapi.responses import StreamingResponse

from app.api.routes import ResourceId
from app.core.logger import get_logger
from app.services.pdf_storage import transaction, touch_workspace, unexpired
from app.core.database import mongo_manager
from app.core.rate_limit import enforce_rate_limit, rate_limit_ip
from app.core.security import get_current_user
from app.models.schemas import (
    ChatMessageOut,
    ChatQueryRequest,
    ChatQueryResponse,
    ChatSessionCreate,
    ChatSessionOut,
    ChatSessionUpdate,
)
from app.services.link_scraper import LinkScrapeError
from app.services.rag_pipeline import ChatResourceNotFound, execute_rag_query, stream_rag_query
from app.services.pdf_limits import ModelError, ModelLimit
from app.services.retrieval import SearchUnavailable
from app.services.url_detector import InvalidLinkError

logger = get_logger("chat")
router = APIRouter(prefix="/chat", tags=["Chat"])


def _to_session_out(doc: dict[str, Any]) -> ChatSessionOut:
    return ChatSessionOut(
        id=doc["_id"],
        workspace_id=doc["workspace_id"],
        user_id=doc["user_id"],
        title=doc["title"],
        response_language=doc.get("response_language", "auto"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _to_message_out(doc: dict[str, Any]) -> ChatMessageOut:
    return ChatMessageOut(
        id=doc["_id"],
        session_id=doc["session_id"],
        workspace_id=doc["workspace_id"],
        role=doc["role"],
        content=doc["content"],
        retrieved_chunks=doc.get("retrieved_chunks", []),
        citations=doc.get("citations", []),
        model_used=doc.get("model_used"),
        latency_ms=doc.get("latency_ms"),
        created_at=doc["created_at"],
    )


@router.get("/sessions", response_model=list[ChatSessionOut])
async def list_sessions(
    workspace_id: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[ChatSessionOut]:
    db = mongo_manager.db
    ws = await db["workspaces"].find_one({"_id": workspace_id, "user_id": current_user["_id"]})
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")

    cursor = (
        db["chat_sessions"]
        .find({"workspace_id": workspace_id, "user_id": current_user["_id"]})
        .sort([("updated_at", -1), ("_id", -1)])
        .skip(offset)
    )
    docs = await cursor.to_list(length=limit)
    return [_to_session_out(d) for d in docs]


@router.post("/sessions", response_model=ChatSessionOut, status_code=201)
async def create_session(
    payload: ChatSessionCreate,
    request: Request,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> ChatSessionOut:
    await rate_limit_ip(request, "session_create_ip", 120)
    await enforce_rate_limit("session_create", current_user["_id"], 30)
    db = mongo_manager.db
    ws = await db["workspaces"].find_one({"_id": payload.workspace_id, "user_id": current_user["_id"]})
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")

    ses_id = f"ses_{uuid.uuid4().hex[:16]}"
    now = datetime.now(timezone.utc)
    doc = {
        "_id": ses_id,
        "workspace_id": payload.workspace_id,
        "user_id": current_user["_id"],
        "title": payload.title,
        "response_language": payload.response_language,
        "created_at": now,
        "updated_at": now,
    }
    async def create(session):
        await touch_workspace(doc, session)
        await db.chat_sessions.insert_one(doc, session=session)
    await transaction(create)
    return _to_session_out(doc)


@router.get("/sessions/{session_id}/messages", response_model=list[ChatMessageOut])
async def get_session_messages(
    session_id: ResourceId,
    newest: bool = False,
    before: str | None = Query(default=None, max_length=80),
    limit: int = Query(default=200, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[ChatMessageOut]:
    db = mongo_manager.db
    ses = await db["chat_sessions"].find_one({"_id": session_id, "user_id": current_user["_id"]})
    if not ses:
        raise HTTPException(status_code=404, detail="Session not found.")
    query = {"session_id": session_id, "user_id": current_user["_id"]}
    if before:
        anchor = await db.chat_messages.find_one({**query, "_id": before}, {"created_at": 1, "role": 1})
        if not anchor:
            raise HTTPException(404, "Message not found.")
        stamp, role = anchor["created_at"], anchor["role"]
        query["$or"] = [{"created_at": {"$lt": stamp}},
                        {"created_at": stamp, "role": {"$gt": role}},
                        {"created_at": stamp, "role": role, "_id": {"$lt": before}}]
    direction = -1 if newest else 1
    cursor = (
        db["chat_messages"]
        .find(query)
        .sort([("created_at", direction), ("role", -direction), ("_id", direction)])
        .skip(offset)
    )
    docs = await cursor.to_list(length=limit)
    refs = ("retrieved_chunks", "citations")
    ids = {row["source_id"] for doc in docs for field in refs for row in doc.get(field, [])}
    if ids:
        live = set(await db.sources.distinct("_id", {
            "_id": {"$in": list(ids)}, "user_id": current_user["_id"],
            "workspace_id": ses["workspace_id"], "status": "indexed", **unexpired()}))
        for doc in docs:
            for field in refs:
                doc[field] = [row for row in doc.get(field, []) if row["source_id"] in live]
    return [_to_message_out(d) for d in docs]


@router.patch("/sessions/{session_id}", response_model=ChatSessionOut)
async def rename_session(
    session_id: ResourceId,
    payload: ChatSessionUpdate,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> ChatSessionOut:
    db = mongo_manager.db
    now = datetime.now(timezone.utc)
    res = await db["chat_sessions"].find_one_and_update(
        {"_id": session_id, "user_id": current_user["_id"]},
        {"$set": {"title": payload.title, "title_generated": True, "updated_at": now}},
        return_document=True,
    )
    if not res:
        raise HTTPException(status_code=404, detail="Session not found.")
    return _to_session_out(res)


@router.delete("/sessions/{session_id}")
async def delete_session(
    session_id: ResourceId,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    db = mongo_manager.db
    async def remove(session):
        uid = current_user["_id"]
        res = await db.chat_sessions.delete_one({"_id": session_id, "user_id": uid}, session=session)
        if not res.deleted_count:
            raise HTTPException(404, "Session not found.")
        await db.chat_messages.delete_many({"session_id": session_id, "user_id": uid}, session=session)
    await transaction(remove)
    return {"status": "deleted", "session_id": session_id}


async def _answer_events(payload: ChatQueryRequest, user_id: str):
    try:
        async for part in stream_rag_query(payload, user_id):
            if isinstance(part, str):
                event = {"type": "delta", "text": part}
            else:
                event = {"type": "done", "data": part.model_dump(mode="json")}
            yield json.dumps(event, ensure_ascii=False) + "\n"
    except ModelError as exc:
        yield json.dumps({"type": "error", "detail": exc.message}) + "\n"
    except (ChatResourceNotFound, SearchUnavailable, InvalidLinkError, LinkScrapeError) as exc:
        yield json.dumps({"type": "error", "detail": str(exc)}) + "\n"
    except Exception as exc:
        logger.warning("Answer stream failed (%s)", type(exc).__name__)
        yield json.dumps({"type": "error", "detail": "The answer was interrupted. Please retry."}) + "\n"


@router.post("/query", response_model=ChatQueryResponse)
async def query_rag(
    payload: ChatQueryRequest,
    request: Request,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> ChatQueryResponse | StreamingResponse:
    await rate_limit_ip(request, "chat_query_ip", 120)
    await enforce_rate_limit("chat_query", current_user["_id"], max_requests=30, window_seconds=60)
    if "application/x-ndjson" in request.headers.get("accept", ""):
        return StreamingResponse(
            _answer_events(payload, current_user["_id"]), media_type="application/x-ndjson",
            headers={"X-Accel-Buffering": "no", "Cache-Control": "private, no-store, no-transform"},
        )
    try:
        return await execute_rag_query(payload, user_id=current_user["_id"])
    except ModelError as exc:
        raise HTTPException(429 if isinstance(exc, ModelLimit) else 503, exc.message) from None
    except (InvalidLinkError,) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except LinkScrapeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from None
    except ChatResourceNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from None
    except SearchUnavailable as exc:
        raise HTTPException(503, str(exc)) from None
    except (ValueError, RuntimeError):
        raise HTTPException(status_code=400, detail="Could not process this question. Please retry.") from None
