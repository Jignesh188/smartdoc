"""Google AI Studio text embeddings for document retrieval."""
import math
import time
from typing import Literal

import httpx

from app.core.config import get_settings
from app.core.logger import get_logger
from app.services.pdf_limits import provider_budget, ModelError, ModelLimit, ModelUnavailable

logger = get_logger("embeddings")


class EmbeddingUnavailable(ModelUnavailable):
    reason = "are temporarily unavailable"


class GeminiEmbeddingService:
    def __init__(self):
        self._client = httpx.AsyncClient(timeout=30)

    async def _embed_batch(self, texts: list[str], kind: Literal["query", "passage"]) -> list[list[float]]:
        settings = get_settings()
        if not settings.GOOGLE_API_KEY.strip():
            raise ModelError("config")
        model = "models/" + settings.GOOGLE_EMBED_MODEL
        dimension = settings.PINECONE_DIMENSION
        # Gemini Embedding 2 uses asymmetric task prompts for retrieval.
        prefix = "task: question answering | query: " if kind == "query" else "title: none | text: "
        requests = [{"model": model, "outputDimensionality": dimension,
                     "content": {"parts": [{"text": prefix + text}]}} for text in texts]
        started = time.monotonic()
        logger.info("Gemini embeddings started model=%s type=%s inputs=%d", model, kind, len(texts))
        try:
            await provider_budget("EMBEDDING", get_settings().EMBEDDING_RPM)
            response = await self._client.post(
                f"https://generativelanguage.googleapis.com/v1beta/{model}:batchEmbedContents",
                headers={"x-goog-api-key": settings.GOOGLE_API_KEY.strip()},
                json={"requests": requests}, timeout=10 if kind == "query" else 30)
            status = response.status_code
            if status != 200:
                logger.warning("Gemini embeddings HTTP %d", status)
                if status == 429:
                    raise ModelLimit(status)
                if status == 408 or status >= 500:
                    raise EmbeddingUnavailable(status)
                raise ModelError(401 if status == 400 and "API_KEY_INVALID" in response.text else status)
            # batchEmbedContents returns one embedding per request in input order.
            rows = response.json()["embeddings"]
            if not isinstance(rows, list) or len(rows) != len(texts):
                raise EmbeddingUnavailable()
            vectors = [row["values"] for row in rows]
            for vector in vectors:
                if (not isinstance(vector, list) or len(vector) != dimension or not any(vector)
                        or not all(type(x) in (int, float) and math.isfinite(x) for x in vector)):
                    raise EmbeddingUnavailable()
        except (httpx.HTTPError, KeyError, TypeError, ValueError, OverflowError):
            raise EmbeddingUnavailable() from None
        logger.info("Gemini embeddings complete vectors=%d dimension=%d elapsed=%.2fs",
                    len(vectors), dimension, time.monotonic()-started)
        return vectors

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        size = get_settings().EMBEDDING_BATCH_SIZE
        vectors = []
        for start in range(0, len(texts), size):
            vectors.extend(await self._embed_batch(texts[start:start+size], "passage"))
        return vectors

    async def embed_query(self, query: str) -> list[float]:
        return (await self._embed_batch([query], "query"))[0]


embedding_service = GeminiEmbeddingService()
