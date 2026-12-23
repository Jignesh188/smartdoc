from __future__ import annotations

import asyncio
import json
import threading
import time
from typing import Any, Optional

from pinecone import NotFoundException, Pinecone, PineconeApiException, ServerlessSpec

from app.core.config import get_settings
from app.core.logger import get_logger

logger = get_logger("vector_store")


class PineconeManager:
    """
    Production Pinecone Serverless manager with workspace namespace isolation,
    auto-dimension detection, and batched async-safe upserts.
    """

    def __init__(self) -> None:
        self._pc: Optional[Pinecone] = None
        self._index: Any = None
        self._writer: Any = None
        self._init_lock = threading.RLock()
        self._dimension: Optional[int] = None

    def _get_client(self) -> Pinecone:
        if self._pc is None:
            settings = get_settings()
            if not settings.PINECONE_API_KEY:
                raise RuntimeError("PINECONE_API_KEY is not configured in backend/.env")
            self._pc = Pinecone(api_key=settings.PINECONE_API_KEY)
        return self._pc

    def ensure_index(self, dimension: int, *, upload: bool = False) -> Any:
        """Only upload preflight may provision an absent index. Reads never create one."""
        with self._init_lock:
            settings = get_settings()
            if dimension and settings.PINECONE_DIMENSION not in (0, dimension):
                raise ValueError("Configured Pinecone dimension differs from embedding")
            if self._index is None or upload:
                pc = self._get_client()
                name = settings.PINECONE_INDEX_NAME
                logger.info("Pinecone lookup index=%s upload=%s", name, upload)
                try:
                    desc = pc.describe_index(name)
                except NotFoundException:
                    self._index = self._writer = self._dimension = None
                    if not upload or not settings.PINECONE_AUTO_CREATE:
                        raise
                    size = dimension or settings.PINECONE_DIMENSION
                    logger.info("Pinecone create index=%s dimension=%d cloud=%s region=%s",
                                name, size, settings.PINECONE_CLOUD, settings.PINECONE_REGION)
                    try:
                        pc.create_index(name=name, dimension=size, metric="cosine", timeout=40,
                                        spec=ServerlessSpec(cloud=settings.PINECONE_CLOUD,
                                                            region=settings.PINECONE_REGION))
                    except PineconeApiException as exc:
                        if exc.status != 409:
                            raise
                        logger.info("Pinecone index created concurrently, verifying configuration")
                    desc = pc.describe_index(name)
                if not desc.status.ready:
                    raise RuntimeError("Pinecone index is not ready")
                if str(desc.metric).lower() != "cosine" or (
                        dimension and int(desc.dimension) != dimension):
                    raise ValueError("Incompatible Pinecone metric or dimension")
                if self._index is None or self._host != desc.host:
                    self._index = pc.Index(host=desc.host)
                    self._host = desc.host
                    self._writer = None
                self._dimension = int(desc.dimension)
                logger.info("Pinecone ready index=%s dimension=%d metric=cosine", name, self._dimension)
            if dimension and dimension != self._dimension:
                raise ValueError("Embedding and Pinecone dimensions differ")
            return self._index

    def _get_writer(self, dimension):
        import grpc
        from pinecone.grpc import PineconeGRPC

        with self._init_lock:
            self.ensure_index(dimension)
            if self._writer is None:
                client = PineconeGRPC(api_key=get_settings().PINECONE_API_KEY)
                # The SDK default channel retries UNAVAILABLE five times per call.
                host = self._host.removeprefix("https://")
                channel = grpc.secure_channel(host if ":" in host else host + ":443",
                                              grpc.ssl_channel_credentials(),
                                              options=(("grpc.enable_retries", 0),))
                self._writer = client.Index(host=self._host, channel=channel)
            return self._writer

    async def upsert_vectors(self, namespace: str, vectors: list[dict[str, Any]], batch_size=64) -> int:
        """One binary upsert for a normal batch, with headroom below 2 MB."""
        if not vectors:
            return 0
        started = time.monotonic()
        index = await asyncio.to_thread(self._get_writer, len(vectors[0]["values"]))
        batch, size = [], 0

        async def send(records):
            response = await asyncio.to_thread(index.upsert, vectors=records, namespace=namespace, timeout=25)
            if response.upserted_count != len(records):
                raise RuntimeError("Incomplete Pinecone acknowledgement")

        for record in vectors:
            # Protobuf packed floats, small scalar metadata and envelope allowance.
            length = len(record["values"]) * 4 + len(json.dumps(record["metadata"])) + 512
            if batch and (size + length > 1_800_000 or len(batch) >= min(1000, batch_size)):
                await send(batch)
                batch, size = [], 0
            if length > 1_800_000:
                raise ValueError("Oversized vector")
            batch.append(record)
            size += length
        if batch:
            await send(batch)
        logger.info("pdf upsert rows=%d seconds=%.3f", len(vectors), time.monotonic() - started)
        return len(vectors)

    async def visible(self, namespace, records):
        """Verify every ID and evidence link, then probe similarity search for this batch."""
        record = records[-1]
        index = await asyncio.to_thread(self._get_writer, len(record["values"]))
        ids = [r["id"] for r in records]
        for delay in (0, 0.5, 1, 2):
            if delay:
                await asyncio.sleep(delay)
            found = (await asyncio.to_thread(index.fetch, ids=ids, namespace=namespace, timeout=6)).vectors
            if any(r["id"] not in found or any(found[r["id"]].metadata.get(k) != r["metadata"][k]
                   for k in ("source_id", "workspace_id", "parent_id")) for r in records):
                continue
            result = await asyncio.to_thread(
                index.query, namespace=namespace, vector=record["values"], top_k=1,
                filter={"parent_id": {"$eq": record["metadata"]["parent_id"]}}, timeout=6,
            )
            if result.matches and result.matches[0].id == record["id"]:
                return True
        return False

    async def query_vectors(
        self,
        namespace: str,
        query_vector: list[float],
        top_k: int = 12,
        metadata_filter: Optional[dict[str, Any]] = None,
    ) -> list[dict[str, Any]]:
        """Query Pinecone namespace and return normalized match dictionaries."""
        index = await asyncio.to_thread(self.ensure_index, len(query_vector))
        kwargs: dict[str, Any] = {
            "namespace": namespace,
            "vector": query_vector,
            "top_k": top_k,
            "include_metadata": True,
        }
        if metadata_filter:
            kwargs["filter"] = metadata_filter

        response = await asyncio.to_thread(index.query, **kwargs)
        matches: list[dict[str, Any]] = []
        for match in getattr(response, "matches", []) or []:
            meta = dict(getattr(match, "metadata", {}) or {})
            matches.append(
                {
                    "id": match.id,
                    "score": float(match.score),
                    **meta,
                }
            )
        return matches

    async def delete_by_source(self, namespace: str, source_id: str) -> None:
        """Delete all vectors belonging to a specific source_id (fallback for pod indexes)."""
        settings = get_settings()
        pc = self._get_client()
        existing = await asyncio.to_thread(lambda: [idx.name for idx in pc.list_indexes()])
        if settings.PINECONE_INDEX_NAME not in existing:
            return
        index = pc.Index(settings.PINECONE_INDEX_NAME)
        await asyncio.to_thread(
            index.delete,
            filter={"source_id": {"$eq": source_id}},
            namespace=namespace,
        )
        logger.info("Deleted Pinecone vectors namespace=%s source_id=%s", namespace, source_id)

    async def delete_namespace(self, namespace: str) -> None:
        """Delete all vectors in a workspace namespace."""
        if not self.is_configured():
            return
        try:
            settings = get_settings()
            pc = self._get_client()
            existing = await asyncio.to_thread(lambda: [idx.name for idx in pc.list_indexes()])
            if settings.PINECONE_INDEX_NAME not in existing:
                return
            index = pc.Index(settings.PINECONE_INDEX_NAME)
            await asyncio.to_thread(index.delete, delete_all=True, namespace=namespace)
            logger.info("Deleted Pinecone namespace=%s", namespace)
        except Exception as exc:
            logger.warning("Pinecone namespace delete warning namespace=%s: %s", namespace, type(exc).__name__)

    def is_configured(self) -> bool:
        return bool(get_settings().PINECONE_API_KEY)


pinecone_manager = PineconeManager()
