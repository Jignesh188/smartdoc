"""Persist validated uploads before indexing. One active job per owner."""
import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.services.pdf_storage import transaction

logger = get_logger("pdf_jobs")


def now():
    return datetime.now(timezone.utc)


async def enqueue(uid, wid, name, data):
    db = mongo_manager.db
    job_id = uuid.uuid4().hex
    doc = {"_id": job_id, "user_id": uid, "workspace_id": wid, "active_owner": uid,
           "name": name, "data": data, "status": "queued", "attempts": 0,
           "available": now() + timedelta(seconds=30), "expires": now() + timedelta(hours=48)}

    async def insert(session):
        owner = await db.workspaces.update_one({"_id": wid, "user_id": uid},
                                               {"$inc": {"upload_revision": 1}}, session=session)
        if not owner.matched_count:
            raise HTTPException(404, "Workspace not found.")
        await db.pdf_jobs.insert_one(doc, session=session)

    try:
        await transaction(insert)
    except DuplicateKeyError:
        raise HTTPException(409, "Another PDF is processing. Check Files before retrying.") from None
    return job_id


def eligible():
    instant = now()
    return {"status": {"$in": ["queued", "running"]}, "available": {"$lte": instant},
            "expires": {"$gt": instant}}


async def work(job_id=None, *, propagate=False):
    jobs = mongo_manager.db.pdf_jobs
    token = uuid.uuid4().hex
    query = eligible()
    if job_id:
        query["_id"] = job_id
        del query["available"]
        query["$or"] = [{"status": "queued"}, {"available": {"$lte": now()}}]
    job = await jobs.find_one_and_update(
        query, {"$set": {"status": "running", "lease": token,
                         "available": now() + timedelta(minutes=6)}, "$inc": {"attempts": 1}},
        return_document=ReturnDocument.AFTER)
    if not job:
        if propagate:
            raise HTTPException(409, "Upload already claimed. Check Files.")
        return
    owner = {"_id": job["_id"], "lease": token}

    async def finish(**fields):
        await jobs.update_one(owner, {"$set": fields, "$unset": {
            "data": "", "lease": "", "available": "", "active_owner": ""}})

    try:
        from app.services.ingestion_service import process_pdf

        if job["attempts"] > 3:
            raise HTTPException(503, "Processing interrupted. Please upload again.")
        result = await process_pdf(job["data"], job["name"], job["user_id"], job["workspace_id"])
        await finish(status="done", source_id=result["_id"])
        return result
    except asyncio.CancelledError:
        # A later status check or maintenance invocation can reclaim the lease.
        raise
    except Exception as exc:
        detail = exc.detail if isinstance(exc, HTTPException) else "Could not process this PDF."
        await finish(status="failed", detail=detail)
        logger.warning("PDF job failed: %s", type(exc).__name__)
        if propagate:
            raise



async def recover_loop():
    """Recover interrupted jobs on long-running hosts. Cron also calls work()."""
    while True:
        await asyncio.sleep(45)
        try:
            await work()
        except Exception as exc:
            logger.warning("PDF recovery deferred: %s", type(exc).__name__)
