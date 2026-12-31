"""Private source originals, retention and deletion."""
import asyncio
import hashlib
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from pymongo.read_concern import ReadConcern
from pymongo.write_concern import WriteConcern

from app.core.database import mongo_manager
from app.core.logger import get_logger

logger = get_logger("pdf_storage")

MAX_PDF_SIZE_BYTES = 4_500_000
RETENTION = timedelta(days=7)


def is_searchable(doc):
    return doc["status"] == "indexed"


def now():
    return datetime.now(timezone.utc)


async def transaction(callback):
    async with await mongo_manager.db.client.start_session() as session:
        return await session.with_transaction(
            callback, read_concern=ReadConcern("snapshot"), write_concern=WriteConcern("majority")
        )


async def touch_workspace(owner, session):
    result = await mongo_manager.db.workspaces.update_one(
        {"_id": owner["workspace_id"], "user_id": owner["user_id"]},
        {"$inc": {"write_revision": 1}}, session=session)
    if not result.matched_count:
        raise HTTPException(404, "Workspace not found.")


def unexpired():
    return {"$or": [{"delete_at": {"$exists": False}}, {"delete_at": {"$gt": now()}}]}


async def schedule_cleanup(source, session=None):
    await mongo_manager.db.pdf_cleanup.update_one(
        {"_id": source["_id"]},
        {"$set": {"namespace": source.get("namespace", source["workspace_id"]),
                  "user_id": source["user_id"], "workspace_id": source["workspace_id"],
                  "vectors": bool(source.get("caption_jobs") or source.get("skipped_images") or source.get("wrote_vectors") or source.get("status") == "indexed"
                                  or source.get("chunk_count")),
                  "due": (source["caption_due"] if source.get("caption_lease") else
                    source["delete_at"] if source.get("status") == "processing" and source.get("wrote_vectors")
                    else now())}},
        upsert=True, session=session,
    )


async def original(doc):
    from app.services.pdf_parser import InvalidPDF
    db = mongo_manager.db
    if "hashes" not in doc:
        old = await db.pdf_parts.find_one({"_id": doc["_id"]}, {"data": 1})
        if old:
            return old["data"]
        raise InvalidPDF("Original PDF unavailable.")
    # Read-only compatibility for existing indexed originals until their retention expires.
    query = {"source_id": doc["_id"], "user_id": doc["user_id"], "workspace_id": doc["workspace_id"]}
    data = bytearray()
    async for row in db.pdf_parts.find(query).sort("index", 1).batch_size(1):
        data.extend(row["data"])
    if len(data) != doc["file_size_bytes"] or hashlib.sha256(data).hexdigest() != doc["content_hash"]:
        raise InvalidPDF("Original PDF unavailable.")
    return data


async def remove_source(source_id, user_id, *, expired_only=False):
    db = mongo_manager.db
    key = {"_id": source_id, "user_id": user_id}
    if expired_only:
        key["delete_at"] = {"$lte": now()}

    async def remove(session):
        source = await db.sources.find_one_and_delete(key, session=session)
        if not source:
            if expired_only:
                return False
            raise HTTPException(404, "Source not found.")
        await schedule_cleanup(source, session)
        return True

    if await transaction(remove):
        await cleanup(source_id)


async def cleanup(source_id):
    """Durable deletion receipt survives a provider outage or a function timeout."""
    from app.core.vector_store import pinecone_manager

    db = mongo_manager.db
    item = await db.pdf_cleanup.find_one({"_id": source_id})
    if not item or item["due"] > now():
        return
    key = {"source_id": source_id}
    logger.info("PDF cleanup started vectors=%s", bool(item.get("vectors")))
    try:
        for collection in (db.pdf_parts, db.pdf_images, db.document_chunks,
                           db.raw_evidence):
            await collection.delete_many(key)
        # Chat turns survive, but their evidence snapshots contain copies of PDF text.
        await db.chat_messages.update_many(
            {"user_id": item["user_id"], "workspace_id": item["workspace_id"],
             "$or": [{"retrieved_chunks.source_id": source_id}, {"citations.source_id": source_id}]},
            {"$pull": {"retrieved_chunks": key, "citations": key}},
        )
        if item.get("vectors"):
            await pinecone_manager.delete_by_source(item["namespace"], source_id)
        await db.pdf_cleanup.delete_one({"_id": source_id, "due": item["due"]})
        logger.info("PDF cleanup finished")
    except Exception as exc:
        logger.warning("Cleanup deferred for %s (%s)", source_id, type(exc).__name__)
        await db.pdf_cleanup.update_one({"_id": source_id}, {"$set": {"due": now() + timedelta(minutes=5)}})


async def expire(source_id):
    source = await mongo_manager.db.sources.find_one({"_id": source_id}, {"user_id": 1})
    if source:
        await remove_source(source_id, source["user_id"], expired_only=True)


async def sweep():
    db = mongo_manager.db

    async def drain(cursor, operation):
        # Limit concurrent provider calls and keep memory independent of backlog.
        async with cursor:
            while batch := await cursor.to_list(4):
                await asyncio.gather(*(operation(row["_id"]) for row in batch))

    await drain(db.sources.find({"delete_at": {"$lte": now()}}, {"_id": 1}).sort("delete_at", 1), expire)
    await drain(db.pdf_cleanup.find({"due": {"$lte": now()}}, {"_id": 1}).sort("due", 1), cleanup)


async def delete_workspace_data(user_id, *, workspace_id=None, delete_account=False):
    """Delete workspace(s) and queue their private objects atomically with respect to admission."""
    db = mongo_manager.db
    if bool(workspace_id) == delete_account:
        raise ValueError("Specify one workspace or an explicit account deletion.")
    owner = {"user_id": user_id}
    workspaces = {"user_id": user_id}
    if workspace_id:
        owner["workspace_id"] = workspace_id
        workspaces["_id"] = workspace_id

    async def detach(session):
        await db.workspaces.delete_many(workspaces, session=session)
        await db.pdf_jobs.delete_many(owner, session=session)
        async for source in db.sources.find(owner, session=session):
            await schedule_cleanup(source, session)
        # Commit the deletion and durable provider cleanup receipts together.
        for collection in (
            db.sources, db.pdf_parts,
            db.pdf_images, db.document_chunks, db.raw_evidence,
            db.chat_sessions, db.chat_messages,
        ):
            await collection.delete_many(owner, session=session)
        if delete_account:
            await db.auth_sessions.delete_many(owner, session=session)
            await db.users.delete_one({"_id": user_id}, session=session)

    await transaction(detach)
