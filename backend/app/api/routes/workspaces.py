from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.services.pdf_storage import delete_workspace_data, unexpired, transaction
from app.api.routes import ResourceId
from app.core.database import mongo_manager
from app.core.rate_limit import enforce_rate_limit, rate_limit_ip
from app.core.security import get_current_user
from app.core.vector_store import pinecone_manager
from app.models.schemas import WorkspaceCreate, WorkspaceOut

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


def _to_workspace_out(doc: dict, source_count: int = 0) -> WorkspaceOut:
    return WorkspaceOut(
        id=doc["_id"],
        user_id=doc["user_id"],
        name=doc["name"],
        description=doc.get("description", ""),
        source_count=source_count,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


async def _insert_workspace(doc, *, default=False):
    db = mongo_manager.db
    async def insert(session):
        uid = doc["user_id"]
        user = await db.users.update_one({"_id": uid, "is_active": {"$ne": False}},
                                         {"$inc": {"workspace_revision": 1}}, session=session)
        if not user.matched_count:
            raise HTTPException(401, "Account unavailable.")
        if default:
            existing = await db.workspaces.find_one({"user_id": uid}, session=session)
            if existing:
                return existing
        await db.workspaces.insert_one(doc, session=session)
        return doc
    return await transaction(insert)


@router.get("", response_model=list[WorkspaceOut])
async def list_workspaces(
    limit: int = Query(default=100, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[WorkspaceOut]:
    docs = await _workspace_documents(current_user, limit, offset)
    db = mongo_manager.db
    ws_ids = [doc["_id"] for doc in docs]
    counts_by_ws: dict[str, int] = {}
    if ws_ids:
        agg = db["sources"].aggregate([
            {"$match": {"workspace_id": {"$in": ws_ids}, "user_id": current_user["_id"], **unexpired()}},
            {"$group": {"_id": "$workspace_id", "count": {"$sum": 1}}},
        ])
        async for row in agg:
            counts_by_ws[row["_id"]] = int(row["count"])

    return [
        _to_workspace_out(doc, source_count=counts_by_ws.get(doc["_id"], 0))
        for doc in docs
    ]


async def workspace_summaries(current_user: dict[str, Any]) -> dict[str, Any]:
    # The workspace picker needs no source aggregation. Look ahead one record
    # to avoid requesting an empty second page for exactly 100 workspaces.
    docs = await _workspace_documents(current_user, 101, 0)
    return {
        "workspaces": [
            _to_workspace_out(doc).model_dump(exclude={"source_count"}) for doc in docs[:100]
        ],
        "has_more": len(docs) > 100,
    }


async def _workspace_documents(current_user: dict[str, Any], limit: int, offset: int) -> list[dict]:
    db = mongo_manager.db
    cursor = db["workspaces"].find({"user_id": current_user["_id"]}).sort([("created_at", 1), ("_id", 1)]).skip(offset).limit(limit)
    docs = await cursor.to_list(length=limit)

    # Auto-create a workspace only if an older user account has zero workspaces
    if not docs and offset == 0:
        total = await db["workspaces"].count_documents({"user_id": current_user["_id"]})
        if total == 0:
            now = datetime.now(timezone.utc)
            ws_id = f"ws_{uuid.uuid4().hex[:12]}"
            new_ws = {
                "_id": ws_id,
                "user_id": current_user["_id"],
                "name": "My Workspace",
                "description": "Personal multimodal PDF knowledge base",
                "pinecone_namespace": ws_id,
                "created_at": now,
                "updated_at": now,
            }
            docs = [await _insert_workspace(new_ws, default=True)]

    return docs


@router.post("", response_model=WorkspaceOut, status_code=201)
async def create_workspace(
    payload: WorkspaceCreate,
    request: Request,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> WorkspaceOut:
    await rate_limit_ip(request, "workspace_create_ip", 120)
    await enforce_rate_limit("workspace_create", current_user["_id"], 30)
    db = mongo_manager.db
    ws_id = f"ws_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc)
    doc = {
        "_id": ws_id,
        "user_id": current_user["_id"],
        "name": payload.name,
        "description": payload.description.strip(),
        "pinecone_namespace": ws_id,
        "created_at": now,
        "updated_at": now,
    }
    await _insert_workspace(doc)
    return _to_workspace_out(doc, source_count=0)


@router.delete("/{workspace_id}")
async def delete_workspace(
    workspace_id: ResourceId,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    db = mongo_manager.db
    ws = await db["workspaces"].find_one({"_id": workspace_id, "user_id": current_user["_id"]})
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")

    await delete_workspace_data(current_user["_id"], workspace_id=workspace_id)
    await pinecone_manager.delete_namespace(ws["pinecone_namespace"])

    return {"status": "deleted", "workspace_id": workspace_id}
