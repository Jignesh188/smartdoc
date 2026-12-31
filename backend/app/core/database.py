from __future__ import annotations

import asyncio
from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, IndexModel

from app.core.config import get_settings
from app.core.logger import get_logger
from app.models.collections import Collections

logger = get_logger("database")


class MongoManager:
    """Async MongoDB Atlas connection manager with connection pooling and normalized indexes."""

    def __init__(self) -> None:
        self._connect_lock = asyncio.Lock()
        self._client: Optional[AsyncIOMotorClient] = None
        self._db: Optional[AsyncIOMotorDatabase] = None

    async def connect(self) -> AsyncIOMotorDatabase:
        async with self._connect_lock:
            return await self._initialize()

    async def _initialize(self) -> AsyncIOMotorDatabase:
        if self._db is not None:
            return self._db

        settings = get_settings()
        logger.info("Connecting to MongoDB Atlas database=%s", settings.MONGODB_DB_NAME)
        client = AsyncIOMotorClient(
            settings.MONGODB_URI,
            maxPoolSize=50,
            minPoolSize=0,
            serverSelectionTimeoutMS=5000,
            uuidRepresentation="standard",
            tz_aware=True,
        )
        db = client[settings.MONGODB_DB_NAME]
        try:
            await client.admin.command("ping")
            await self.ensure_indexes(db)
        except BaseException:
            client.close()
            raise
        self._client, self._db = client, db
        return db

    async def ensure_indexes(self, db: AsyncIOMotorDatabase) -> None:
        await asyncio.gather(
            db[Collections.USERS].create_indexes([
                IndexModel([("email", ASCENDING)], unique=True, name="ux_users_email"),
                IndexModel([("google_sub", ASCENDING)], unique=True, sparse=True, name="ux_users_google_sub"),
                IndexModel([("is_active", ASCENDING)], name="ix_users_active"),
            ]),
            db.pdf_jobs.create_indexes([
                IndexModel([("expires", ASCENDING)], expireAfterSeconds=0),
                IndexModel([("active_owner", ASCENDING)], unique=True, sparse=True),
                IndexModel([("status", ASCENDING), ("available", ASCENDING)]),
            ]),
            db[Collections.GOOGLE_CHALLENGES].create_index("expires_at", expireAfterSeconds=0),
            db[Collections.AUTH_SESSIONS].create_indexes([
                IndexModel([("user_id", ASCENDING)], name="ix_auth_sessions_user"),
                IndexModel([("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_auth_sessions_exp"),
            ]),
            db[Collections.WORKSPACES].create_indexes([
                IndexModel([("user_id", ASCENDING), ("created_at", ASCENDING)], name="ix_workspaces_user_created"),
                IndexModel([("pinecone_namespace", ASCENDING)], unique=True, name="ux_workspaces_ns"),
            ]),
            db[Collections.SOURCES].create_indexes([
                IndexModel(
                    [("workspace_id", ASCENDING), ("content_hash", ASCENDING)],
                    unique=True,
                    name="ux_sources_ws_hash",
                ),
                IndexModel(
                    [("user_id", ASCENDING), ("workspace_id", ASCENDING), ("created_at", DESCENDING)],
                    name="ix_sources_user_ws_created",
                ),
                IndexModel([("user_id", ASCENDING)], unique=True, partialFilterExpression={"busy": True},
                           name="ux_pdf_busy_user"),
                IndexModel([("user_id", ASCENDING), ("status", ASCENDING)]),
                IndexModel([("status", ASCENDING)], name="ix_sources_status"),
                IndexModel([("delete_at", ASCENDING)]),
                IndexModel([("status", ASCENDING), ("updated_at", ASCENDING)]),
            ]),
        )

        # Independent collections can be checked concurrently on cold starts.
        await asyncio.gather(
            db[Collections.PDF_CLEANUP].create_index("due"),
            db[Collections.SOURCES].create_index("caption_due", sparse=True),
            db[Collections.PDF_IMAGES].create_index([("workspace_id", 1), ("image_hash", 1)],
                                       partialFilterExpression={"caption": {"$exists": True}}),
            *(collection.create_indexes([
                IndexModel([("source_id", ASCENDING)]),
                IndexModel([("delete_at", ASCENDING)], expireAfterSeconds=0),
            ]) for collection in (db[Collections.PDF_PARTS], db[Collections.PDF_IMAGES])),
        )

        await db[Collections.DOCUMENT_CHUNKS].create_indexes([
            IndexModel([("pinecone_vector_id", ASCENDING)], unique=True, name="ux_chunks_vector_id"),
            IndexModel([("source_id", ASCENDING), ("chunk_index", ASCENDING)], name="ix_chunks_source_idx"),
            IndexModel(
                [("user_id", ASCENDING), ("workspace_id", ASCENDING), ("kind", ASCENDING)],
                name="ix_chunks_user_ws_kind",
            ),
        ])

        # Use a separate language override: chunk.language contains ISO codes,
        # including languages which MongoDB does not have a stemmer for.
        await db[Collections.DOCUMENT_CHUNKS].create_index(
            [("user_id", ASCENDING), ("workspace_id", ASCENDING), ("content", "text")],
            name="ix_chunks_workspace_text", default_language="none", language_override="fts_language",
        )

        await asyncio.gather(
            db[Collections.RAW_EVIDENCE].create_indexes([
                IndexModel([("parent_id", ASCENDING)], unique=True, name="ux_raw_evidence_parent_id"),
                IndexModel([("source_id", ASCENDING), ("page_number", ASCENDING), ("chunk_index", ASCENDING)]),
                IndexModel(
                    [("user_id", ASCENDING), ("workspace_id", ASCENDING), ("source_id", ASCENDING)],
                    name="ix_raw_evidence_user_ws_source",
                ),
            ]),
            db[Collections.CHAT_SESSIONS].create_indexes([
                IndexModel(
                    [("user_id", ASCENDING), ("workspace_id", ASCENDING), ("updated_at", DESCENDING)],
                    name="ix_sessions_user_ws_updated",
                ),
            ]),
            db[Collections.CHAT_MESSAGES].create_indexes([
                IndexModel([("session_id", ASCENDING), ("created_at", ASCENDING)], name="ix_messages_session_created"),
                IndexModel([("user_id", ASCENDING), ("workspace_id", ASCENDING)], name="ix_messages_user_ws"),
            ]),
            db[Collections.RATE_LIMITS].create_indexes([
                IndexModel([("expires_at", ASCENDING)], expireAfterSeconds=0, name="ttl_rate_limits_exp"),
            ]),
        )

        logger.info("All MongoDB Atlas collection indexes verified.")

    @property
    def db(self) -> AsyncIOMotorDatabase:
        if self._db is None:
            raise RuntimeError("MongoDB is not connected. Call connect() first.")
        return self._db

    async def ping(self) -> bool:
        try:
            if self._client is None:
                return False
            await self._client.admin.command("ping")
            return True
        except Exception as exc:
            logger.warning("MongoDB ping failed: %s", type(exc).__name__)
            return False

    async def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None
            self._db = None
            logger.info("MongoDB Atlas connection closed.")


mongo_manager = MongoManager()
