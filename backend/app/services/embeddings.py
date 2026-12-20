from __future__ import annotations

from typing import Literal
from array import array
import base64
import math
import sys
import time

from app.services.pdf_limits import reserve_calls, RetryLater

from openai import APIConnectionError, AsyncOpenAI

from app.core.config import get_settings
from app.core.logger import get_logger

logger = get_logger("embeddings")


def ordered_vectors(response, count):
    data = sorted(response.data, key=lambda item: item.index)
    if [item.index for item in data] != list(range(count)):
        raise RuntimeError("Embedding batch did not match input indices")
    return [item.embedding for item in data]


class EmbeddingUnavailable(RetryLater):
    """Provider reported an unavailable deployment, even if HTTP status was 400."""


class NvidiaEmbeddingService:
    """Async NVIDIA NIM Embedding client for `nvidia/nemotron-3.5-embed-8b`."""

    def __init__(self) -> None:
        self._client: AsyncOpenAI | None = None
        self._retry_after = 0.0

    def _get_client(self) -> AsyncOpenAI:
        if self._client is None:
            settings = get_settings()
            if not settings.NVIDIA_API_KEY:
                raise RuntimeError("NVIDIA_API_KEY is not configured in backend/.env")
            self._client = AsyncOpenAI(
                api_key=settings.NVIDIA_API_KEY,
                base_url=settings.NVIDIA_BASE_URL,
                timeout=60.0,
                max_retries=2,
            )
        return self._client

    async def _embed_batch(
        self,
        texts: list[str],
        input_type: Literal["query", "passage"],
    ) -> list[list[float] | None]:
        settings = get_settings()
        if time.monotonic() < self._retry_after:
            raise EmbeddingUnavailable(120)
        client = self._get_client()
        passage = input_type == "passage"
        if passage:
            await reserve_calls("embed", settings.PDF_EMBED_RPM)
        try:
            response = await client.with_options(timeout=40 if passage else 10, max_retries=0).embeddings.create(
                model=settings.NVIDIA_EMBED_MODEL, input=texts, encoding_format="base64",
                extra_body={"input_type": input_type, "truncate": "END"},
            )
        except Exception as exc:
            status = getattr(exc, "status_code", None)
            detail = str(getattr(exc, "body", None) or exc).lower()
            if (isinstance(exc, APIConnectionError) or status in (500, 502, 503, 504)
                    or "degraded" in detail or "function cannot be invoked" in detail):
                self._retry_after = time.monotonic() + 60
                logger.warning("Embedding deployment unavailable (%s)", status)
                raise EmbeddingUnavailable(120) from None
            if status == 429:
                retry = getattr(getattr(exc, "response", None), "headers", {}).get("retry-after", "")
                raise RetryLater(int(retry) if retry.isdigit() else 60) from None
            if passage and any(term in detail for term in ("content safety", "content filter", "content_filter")):
                if len(texts) == 1:
                    return [None]
                mid = len(texts) // 2
                left = await self._embed_batch(texts[:mid], "passage")
                return left + await self._embed_batch(texts[mid:], "passage")
            raise

        vectors = []
        for item in ordered_vectors(response, len(texts)):
            if isinstance(item, str):
                values = array("f")
                values.frombytes(base64.b64decode(item, validate=True))
                if sys.byteorder != "little":
                    values.byteswap()
                item = values.tolist()
            if not any(item) or not all(math.isfinite(x) for x in item):
                raise RuntimeError("Invalid embedding")
            vectors.append(item)
        return vectors

    async def embed_passages(self, texts: list[str]) -> list[list[float] | None]:
        """Embeds document chunks in configurable batches."""
        if not texts:
            return []
        settings = get_settings()
        batch_size = max(1, settings.EMBEDDING_BATCH_SIZE)
        all_vectors: list[list[float] | None] = []

        for i in range(0, len(texts), batch_size):
            batch = texts[i : i + batch_size]
            vectors = await self._embed_batch(batch, input_type="passage")
            all_vectors.extend(vectors)

        return all_vectors

    async def embed_query(self, query: str) -> list[float]:
        """Embeds a user query."""
        vectors = await self._embed_batch([query], input_type="query")
        if not vectors or vectors[0] is None:
            raise RuntimeError("Missing query vector")
        return vectors[0]


embedding_service = NvidiaEmbeddingService()
