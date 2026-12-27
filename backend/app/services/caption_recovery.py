"""Repair one missing image at a time, using an expiring per-source lease."""
import asyncio
import time
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from pymongo import ReturnDocument

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.services import ingestion_service as jobs
from app.services.pdf_parser import ExtractedElement
from app.services.pdf_storage import now, transaction

logger = get_logger("caption_recovery")
DELAYS = (60, 300, 1800, 7200)


def _job(key, reason, attempt):
    delay = DELAYS[attempt]
    if reason in (401, 403, 404, "config"):
        delay = max(delay, 900)
    elif reason == 429:
        delay = max(delay, 300)
    return dict(key=key, reason=reason, attempt=attempt, due=time.time()+delay)


def _fields(queue, skipped, searchable):
    queue.sort(key=lambda item: item["due"])
    warnings = []
    if queue:
        warnings.append(f"Background processing will retry {len(queue)} missing image descriptions.")
        reasons = {item["reason"] for item in queue}
        if 429 in reasons:
            warnings.append("Google vision rate limit or quota reached.")
        if reasons.intersection({401, 403, "config"}):
            warnings.append("Check Google vision credentials and access.")
        if 404 in reasons:
            warnings.append("Check the configured Google vision model.")
    if skipped:
        warnings.append(f"Image descriptions still unavailable after retries: {skipped}.")
    return dict(caption_jobs=queue, skipped_images=skipped, warnings=warnings,
                status="indexed" if searchable else ("pending" if queue else "failed"))


def schedule(errors, searchable):
    fields = _fields([_job(key, reason, 0) for key, reason in errors.items()], 0, searchable)
    fields["caption_due"] = datetime.fromtimestamp(fields["caption_jobs"][0]["due"], timezone.utc)
    return fields


async def _repair(source, lease, key):
    sid = source["_id"]
    owner = dict(user_id=source["user_id"], workspace_id=source["workspace_id"], source_id=sid)
    selector = {**owner, "_id": sid+":"+key, "delete_at": {"$gt": now()}}
    images = mongo_manager.db.pdf_images
    asset = await images.find_one(selector)
    if not asset:
        raise ValueError("Missing image")
    elements = [ExtractedElement("image", image_hash=key, **item) for item in asset["occurrences"]]
    caption = asset.get("caption")
    if not caption:
        async with httpx.AsyncClient(timeout=httpx.Timeout(40, connect=8)) as client:
            async with jobs.get_vision_slots():
                caption = await jobs.caption_single_image(client, asset["data"], elements[0].page_number)
        if not jobs.valid_caption(caption):
            raise ValueError("Empty caption")
        saved = await images.update_one(selector, {"$set": {
            "caption": caption, "caption_model": get_settings().GOOGLE_VISION_MODEL}})
        if not saved.matched_count:
            raise ValueError("Expired image")
    chunks = await asyncio.to_thread(jobs.build_multimodal_chunks, sid, source["content_hash"],
                                     elements, {key: caption})
    if not chunks:
        raise ValueError("Empty image evidence")
    for chunk in chunks:
        chunk.chunk_index += source["chunk_count"]
    return await jobs.index_chunks(source, owner, chunks, lease=lease)


async def recover_one():
    db = mongo_manager.db
    token = uuid.uuid4().hex
    source = await db.sources.find_one_and_update(
        {"caption_due": {"$lte": now()}, "delete_at": {"$gt": now()},
         "status": {"$in": ["pending", "indexed"]}},
        {"$set": {"caption_due": now()+timedelta(minutes=4), "caption_lease": token}},
        sort=[("caption_due", 1)], return_document=ReturnDocument.AFTER)
    if not source:
        return False
    lease = {"_id": source["_id"], "caption_lease": token}
    queue = source["caption_jobs"]
    job = queue.pop(0)
    skipped = source.get("skipped_images", 0)
    raw, docs = [], []
    try:
        async with asyncio.timeout(150):
            raw, docs = await _repair(source, lease, job["key"])
    except Exception as exc:
        code = getattr(exc, "status_code", None)
        if code in (401, 403, 404, 429, "config"):
            # Avoid a burst of identical failures across a large scan.
            for other in queue:
                other["due"] = max(other["due"], time.time() + (300 if code == 429 else 900))
        attempt = job["attempt"] + 1
        logger.warning("Image repair source=%s attempt=%d error=%s status=%s",
                       source["_id"], attempt, type(exc).__name__, code)
        if attempt < len(DELAYS):
            queue.append(_job(job["key"], code or "unavailable", attempt))
        else:
            skipped += 1

    fields = _fields(queue, skipped, bool(source["chunk_count"] or docs))
    fields["updated_at"] = now()
    unset = {"caption_lease": ""}
    if queue:
        fields["caption_due"] = datetime.fromtimestamp(queue[0]["due"], timezone.utc)
    else:
        unset["caption_due"] = ""
    update = {"$set": fields, "$unset": unset, "$inc": {
        "chunk_count": len(docs), "image_chunk_count": len(docs),
        "tokens": sum(row["token_count"] for row in docs)}}

    async def commit(session):
        result = await db.sources.update_one({**lease, "delete_at": {"$gt": now()}}, update, session=session)
        if result.matched_count and docs:
            await db.raw_evidence.insert_many(raw, session=session)
            await db.document_chunks.insert_many(docs, session=session)
            return True
        return False

    if await transaction(commit):
        logger.info("Image repaired source=%s chunks=%d remaining=%d", source["_id"], len(docs), len(queue))
    return True


async def run():
    idle_delay = 20
    while True:
        try:
            if await recover_one():
                idle_delay = 20
                continue
            idle_delay = min(120, idle_delay * 2)
        except Exception as exc:
            logger.warning("Image recovery deferred (%s)", type(exc).__name__)
            idle_delay = min(120, idle_delay * 2)
        await asyncio.sleep(idle_delay)

async def sweep_loop():
    from app.services.pdf_storage import sweep
    while True:
        try:
            await sweep()
        except Exception as exc:
            logger.warning("Cleanup deferred (%s)", type(exc).__name__)
        await asyncio.sleep(300)
