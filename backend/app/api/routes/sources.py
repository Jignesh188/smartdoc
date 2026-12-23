from __future__ import annotations

import secrets
from pathlib import Path
from typing import Annotated, Any

from fastapi import Path as PathParam
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse

from app.core.config import get_settings
from app.api.routes import ResourceId
from app.api.presenters import source_out
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.core.security import get_current_user
from app.models.schemas import (
    GalleryGroupOut, PageEvidenceOut, SourceOut, SourceOverviewOut,
)
from app.services import pdf_storage as storage


logger = get_logger("sources")
router = APIRouter(prefix="/sources", tags=["Sources"])


async def _verify_workspace_owner(workspace_id: str, user_id: str) -> dict[str, Any]:
    db = mongo_manager.db
    ws = await db["workspaces"].find_one({"_id": workspace_id, "user_id": user_id})
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found.")
    return ws


@router.get("/{source_id}/pages/{page}/preview")
async def preview(source_id: ResourceId, page: int, current_user=Depends(get_current_user)):
    from app.services.ingestion_service import preview_page
    owner = {"user_id": current_user["_id"], "_id": source_id}
    source = await mongo_manager.db.sources.find_one({**owner, **storage.unexpired()})
    if not source or not storage.is_searchable(source) or page < 1 or page > source.get("page_count", 0):
        raise HTTPException(404, "Page unavailable.")
    try:
        original = await storage.original(source)
    except ValueError:
        raise HTTPException(404, "Original unavailable.") from None
    return Response(await preview_page(original, page), media_type="image/jpeg",
                    headers={"Cache-Control": "private, no-store"})


def verify_internal(request: Request):
    secret = get_settings().CRON_SECRET
    if not secret or not secrets.compare_digest(request.headers.get("authorization", "").encode(),
                                                ("Bearer " + secret).encode()):
        raise HTTPException(401, "Unauthorized")


@router.get("/maintenance", dependencies=[Depends(verify_internal)])
async def maintenance():
    await mongo_manager.connect()
    await storage.sweep()
    # Serverless deployments can suspend the lifespan worker between requests.
    from app.services.caption_recovery import recover_one
    await recover_one()
    return {"ok": True}


@router.post("/upload", response_model=SourceOut)
async def upload_pdf(request: Request, workspace_id: str = Query(min_length=1, max_length=64),
                     filename: str = Query(min_length=5, max_length=255), user=Depends(get_current_user)):
    from app.core.rate_limit import enforce_rate_limit, rate_limit_ip
    from app.services.ingestion_service import process_pdf
    from app.api.pdf_request import read_pdf

    uid = user["_id"]
    await rate_limit_ip(request, "pdf_upload_ip", max_requests=120)
    await enforce_rate_limit("pdf_upload", uid, max_requests=20, window_seconds=60)
    await _verify_workspace_owner(workspace_id, uid)
    logger.info("PDF authorization and rate checks passed")
    data = await read_pdf(request, filename)
    logger.info("PDF request validated bytes=%d", len(data))
    return source_out(await process_pdf(data, filename, uid, workspace_id))


@router.get("/overview", response_model=SourceOverviewOut)
async def overview(workspace_id: str = Query(min_length=1, max_length=64), offset: int = Query(default=0, ge=0),
                   current_user=Depends(get_current_user)):
    uid = current_user["_id"]
    await _verify_workspace_owner(workspace_id, uid)
    query = {"workspace_id": workspace_id, "user_id": uid, "status": {"$ne": "processing"}, **storage.unexpired()}
    db = mongo_manager.db
    docs = await db.sources.find(query).sort(
        [("created_at", -1), ("_id", -1)]).skip(offset).to_list(201)
    return {"sources": [source_out(d) for d in docs[:200]], "more": len(docs) > 200}


@router.get("", response_model=list[SourceOut])
async def list_sources(
    workspace_id: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[SourceOut]:
    await _verify_workspace_owner(workspace_id, current_user["_id"])
    db = mongo_manager.db
    cursor = db["sources"].find({"workspace_id": workspace_id, "user_id": current_user["_id"], **storage.unexpired()}).sort("created_at", -1).skip(offset)
    docs = await cursor.to_list(length=limit)
    return [source_out(d) for d in docs]


@router.get("/{source_id}/pages/{page_number}/evidence", response_model=list[PageEvidenceOut])
async def get_page_evidence(
    source_id: ResourceId,
    page_number: int,
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=200, ge=1, le=200),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return all extracted text, table, and image elements for a specific PDF page in order."""
    if page_number < 1:
        raise HTTPException(status_code=400, detail="Page number must be >= 1.")
    db = mongo_manager.db
    source = await db["sources"].find_one({"_id": source_id, "user_id": current_user["_id"], **storage.unexpired()})
    if not source or not storage.is_searchable(source):
        raise HTTPException(status_code=404, detail="Source not found.")

    cursor = (
        db["raw_evidence"]
        .find({"source_id": source_id, "user_id": current_user["_id"], "page_number": page_number})
        .sort("chunk_index", 1).skip(offset)
    )
    docs = await cursor.to_list(length=limit)
    return [
        {
            "parent_id": d["parent_id"],
            "source_id": d["source_id"],
            "source_title": d.get("source_title", source["title"]),
            "kind": d["kind"],
            "page_number": d.get("page_number"),
            "chunk_index": d.get("chunk_index", 0),
            "raw_content": d.get("raw_content", ""),
            "image_url": d.get("image_url"),
            "language": d.get("language", "en"),
            "extracted_links": d.get("extracted_links", []),
        }
        for d in docs
    ]


@router.get("/images/gallery", response_model=list[GalleryGroupOut])
async def get_extracted_images_gallery(
    workspace_id: str = Query(..., min_length=1, max_length=64),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    current_user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    """Return all extracted PDF images for a workspace, grouped by document and ordered by page."""
    await _verify_workspace_owner(workspace_id, current_user["_id"])
    db = mongo_manager.db

    sources = await db.sources.find(
        {
            "workspace_id": workspace_id,
            "user_id": current_user["_id"],
            "$and": [
                {"status": "indexed"},
                storage.unexpired(),
            ],
        },
        {"_id": 1},
    ).to_list(length=None)
    source_filters = [{"source_id": src["_id"]} for src in sources]
    if not source_filters:
        return []
    cursor = (
        db["raw_evidence"]
        .find(
            {
                "workspace_id": workspace_id,
                "user_id": current_user["_id"],
                "kind": "image",
                "image_url": {"$ne": None},
                "continuation": {"$ne": True},
                "$or": source_filters,
            }
        )
        .sort([("source_title", 1), ("source_id", 1), ("page_number", 1), ("chunk_index", 1)])
        .skip(offset)
    )
    docs = await cursor.to_list(length=limit)

    grouped: dict[str, dict[str, Any]] = {}
    for d in docs:
        sid = d["source_id"]
        if sid not in grouped:
            grouped[sid] = {
                "source_id": sid,
                "source_title": d.get("source_title", "PDF Document"),
                "images": [],
            }
        grouped[sid]["images"].append(
            {
                "parent_id": d["parent_id"],
                "source_id": sid,
                "source_title": d.get("source_title", "PDF Document"),
                "page_number": d.get("page_number"),
                "chunk_index": d.get("chunk_index", 0),
                "image_url": d["image_url"],
                "caption": d.get("raw_content", ""),
            }
        )

    return list(grouped.values())


@router.get("/images/{workspace_id}/{source_id}/{filename}")
async def serve_extracted_image(
    workspace_id: ResourceId,
    source_id: ResourceId,
    filename: Annotated[str, PathParam(min_length=1, max_length=255)],
    current_user: dict[str, Any] = Depends(get_current_user),
) -> Response:
    if (
        not workspace_id
        or not source_id
        or not filename
        or Path(workspace_id).name != workspace_id
        or Path(source_id).name != source_id
        or Path(filename).name != filename
    ):
        raise HTTPException(status_code=404, detail="Extracted image not found.")

    await _verify_workspace_owner(workspace_id, current_user["_id"])

    db = mongo_manager.db
    owner = {"workspace_id": workspace_id, "user_id": current_user["_id"]}
    source = await db["sources"].find_one({**owner, "_id": source_id, **storage.unexpired()})
    if not source or not storage.is_searchable(source):
        raise HTTPException(status_code=404, detail="Extracted image not found.")

    image = await db["raw_evidence"].find_one({
        **owner, "source_id": source_id, "kind": "image",
        "image_url": f"/api/v1/sources/images/{workspace_id}/{source_id}/{filename}",
    })
    if image and image.get("image_id"):
        asset = await db.pdf_images.find_one({**owner, "source_id": source_id, "_id": image["image_id"]})
        if not asset:
            raise HTTPException(404, "Extracted image not found.")
        return Response(asset["data"], media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})

    # Read-only compatibility with pre-migration images.
    base_dir = Path(get_settings().EXTRACTED_IMAGES_DIR).resolve()
    target = (base_dir / workspace_id / source_id / filename).resolve()
    if (
        not image
        or not image.get("image_path")
        or Path(image["image_path"]).resolve() != target
        or not target.is_relative_to(base_dir)
        or not target.is_file()
    ):
        raise HTTPException(status_code=404, detail="Extracted image not found.")
    return FileResponse(path=str(target), media_type="image/jpeg", headers={"Cache-Control": "private, no-store"})


@router.delete("/{source_id}")
async def delete_source(
    source_id: ResourceId,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    await storage.remove_source(source_id, current_user["_id"])
    return {"status": "deleted", "source_id": source_id}
