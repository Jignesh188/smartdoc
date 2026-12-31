from __future__ import annotations

import asyncio
import secrets
from collections import OrderedDict
from pathlib import Path
from typing import Annotated, Any

from fastapi import BackgroundTasks, Path as PathParam
from fastapi.responses import JSONResponse
from app.services import pdf_jobs
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response

from app.core.config import get_settings
from app.api.routes import ResourceId
from app.api.presenters import source_out
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.core.redis_cache import hash_id, redis_cache
from app.core.security import get_current_user
from app.models.schemas import (
    GalleryGroupOut, PageEvidenceOut, SourceOut, SourceOverviewOut,
)
from app.services import pdf_storage as storage


logger = get_logger("sources")
router = APIRouter(prefix="/sources", tags=["Sources"])

_PREVIEW_CACHE_MAX = 64
_preview_cache: OrderedDict[tuple[str, str, str, int], bytes] = OrderedDict()


def _get_cached_preview(key: tuple[str, str, str, int]) -> bytes | None:
    data = _preview_cache.get(key)
    if data is not None:
        _preview_cache.move_to_end(key)
    return data


def _set_cached_preview(key: tuple[str, str, str, int], data: bytes) -> None:
    _preview_cache[key] = data
    _preview_cache.move_to_end(key)
    while len(_preview_cache) > _PREVIEW_CACHE_MAX:
        _preview_cache.popitem(last=False)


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
    if not source or source.get("source_type", "pdf") != "pdf" or not storage.is_searchable(source) or page < 1 or page > source.get("page_count", 0):
        raise HTTPException(404, "Page unavailable.")
    cache_key = (current_user["_id"], source_id, source.get("content_hash", ""), page)
    redis_preview_key = redis_cache.key(
        "preview", hash_id(current_user["_id"]), source_id, source.get("content_hash", ""), str(page)
    )
    cached = _get_cached_preview(cache_key)
    if cached is not None:
        return Response(cached, media_type="image/jpeg",
                        headers={"Cache-Control": "private, no-store"})
    redis_cached = await redis_cache.get_bytes(redis_preview_key)
    if redis_cached is not None:
        _set_cached_preview(cache_key, redis_cached)
        return Response(redis_cached, media_type="image/jpeg",
                        headers={"Cache-Control": "private, no-store"})
    try:
        original = await storage.original(source)
    except ValueError:
        raise HTTPException(404, "Original unavailable.") from None
    rendered = await preview_page(original, page)
    _set_cached_preview(cache_key, rendered)
    await redis_cache.set_bytes(redis_preview_key, rendered, ttl_seconds=600)
    return Response(rendered, media_type="image/jpeg",
                    headers={"Cache-Control": "private, no-store"})


def verify_internal(request: Request):
    secret = get_settings().CRON_SECRET
    if not secret or not secrets.compare_digest(request.headers.get("authorization", "").encode(),
                                                ("Bearer " + secret).encode()):
        raise HTTPException(401, "Unauthorized")


@router.get("/maintenance", dependencies=[Depends(verify_internal)])
async def maintenance():
    await mongo_manager.connect()
    from app.services.caption_recovery import recover_one

    async def recover():
        async with asyncio.timeout(225):
            while await recover_one():
                pass

    results = await asyncio.gather(pdf_jobs.work(), asyncio.wait_for(storage.sweep(), 90), recover(), return_exceptions=True)
    for result in results:
        if isinstance(result, BaseException) and not isinstance(result, TimeoutError):
            raise result
    return {"ok": True}


@router.post("/upload", response_model=SourceOut)
async def upload_pdf(request: Request, tasks: BackgroundTasks, background: bool = False,
                     workspace_id: str = Query(min_length=1, max_length=64),
                     filename: str = Query(min_length=5, max_length=255), user=Depends(get_current_user)):
    from app.core.rate_limit import enforce_rate_limit, rate_limit_ip
    from app.api.pdf_request import read_pdf

    uid = user["_id"]
    await rate_limit_ip(request, "pdf_upload_ip", max_requests=120)
    await enforce_rate_limit("pdf_upload", uid, max_requests=20, window_seconds=60)
    await _verify_workspace_owner(workspace_id, uid)
    logger.info("PDF authorization and rate checks passed")
    data = await read_pdf(request, filename)
    logger.info("PDF request validated bytes=%d", len(data))
    job_id = await pdf_jobs.enqueue(uid, workspace_id, filename, data)
    if background:
        tasks.add_task(pdf_jobs.work, job_id)
        return JSONResponse({"job_id": job_id, "status": "queued"}, status_code=202)
    return source_out(await pdf_jobs.work(job_id, propagate=True))


@router.get("/jobs/{job_id}")
async def job_status(job_id: str, tasks: BackgroundTasks, user=Depends(get_current_user)):
    db = mongo_manager.db
    uid = user["_id"]
    job = await db.pdf_jobs.find_one({"_id": job_id, "user_id": uid},
                                     {"status": 1, "detail": 1, "source_id": 1, "available": 1})
    if not job:
        raise HTTPException(404, "Upload unavailable.")
    if job["status"] == "done":
        doc = await db.sources.find_one({"_id": job["source_id"], "user_id": uid, **storage.unexpired()})
        if not doc:
            raise HTTPException(404, "Document unavailable.")
        return source_out(doc)
    if job["status"] == "failed":
        raise HTTPException(422, job["detail"])
    if job["available"] <= pdf_jobs.now():
        tasks.add_task(pdf_jobs.work, job_id)
    return JSONResponse({"job_id": job_id, "status": job["status"]}, status_code=202)


@router.get("/overview", response_model=SourceOverviewOut)
async def overview(workspace_id: str = Query(min_length=1, max_length=64), offset: int = Query(default=0, ge=0),
                   current_user=Depends(get_current_user)):
    uid = current_user["_id"]
    await _verify_workspace_owner(workspace_id, uid)
    query = {"workspace_id": workspace_id, "user_id": uid, "status": {"$ne": "processing"}, **storage.unexpired()}
    db = mongo_manager.db
    docs = await db.sources.find(
        query,
        {"raw_markdown": 0, "extracted_links": 0, "extracted_images": 0},
    ).sort(
        [("created_at", -1), ("_id", -1)]).skip(offset).to_list(201)
    return {"sources": [source_out(d) for d in docs[:200]], "more": len(docs) > 200}


@router.get("/{source_id}/markdown")
async def get_url_source_markdown(
    source_id: ResourceId,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Return full scraped Markdown content and metadata for a URL source."""
    db = mongo_manager.db
    source = await db.sources.find_one(
        {"_id": source_id, "user_id": current_user["_id"], "source_type": "url", **storage.unexpired()}
    )
    if not source or not storage.is_searchable(source):
        raise HTTPException(status_code=404, detail="Scraped link not found.")

    markdown = source.get("raw_markdown")
    links = list(source.get("extracted_links") or [])
    images = list(source.get("extracted_images") or [])
    if not isinstance(markdown, str) or not markdown.strip():
        # Compatibility fallback for URLs scraped before raw_markdown was stored on the source doc.
        docs = await (
            db.raw_evidence
            .find({"source_id": source_id, "user_id": current_user["_id"]})
            .sort("chunk_index", 1)
            .to_list(length=500)
        )
        markdown = "\n\n".join(str(d.get("raw_content", "")).strip() for d in docs if d.get("raw_content"))
        if not links:
            seen_links: dict[str, None] = {}
            for d in docs:
                for u in d.get("extracted_links") or []:
                    if isinstance(u, str):
                        seen_links.setdefault(u, None)
            links = list(seen_links)[:200]

    return {
        "source_id": source["_id"],
        "title": source.get("title", ""),
        "source_url": source.get("source_url", ""),
        "domain": source.get("domain", ""),
        "description": source.get("description", ""),
        "markdown": markdown or "",
        "extracted_links": links,
        "extracted_images": images,
        "chunk_count": source.get("chunk_count", 0),
        "table_chunk_count": source.get("table_chunk_count", 0),
        "link_count": source.get("link_count", len(links)),
        "image_count": source.get("image_count", len(images)),
        "created_at": source.get("created_at"),
    }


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
            **storage.unexpired(),
        },
        {"_id": 1, "status": 1},
    ).to_list(length=None)
    source_filters = [{"source_id": src["_id"]} for src in sources if storage.is_searchable(src)]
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

    raise HTTPException(status_code=404, detail="Extracted image not found.")


@router.delete("/{source_id}")
async def delete_source(
    source_id: ResourceId,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    await storage.remove_source(source_id, current_user["_id"])
    return {"status": "deleted", "source_id": source_id}
