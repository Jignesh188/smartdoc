"""Combine scoped MongoDB text and Pinecone semantic rankings."""
from __future__ import annotations

import asyncio
import unicodedata

from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.core.vector_store import pinecone_manager
from app.services.embeddings import embedding_service
from app.services.pdf_storage import published_count

logger = get_logger("retrieval")


class SearchUnavailable(RuntimeError):
    pass


_STOP = frozenset("a an and are as at be by can could did do does for from give how i in is it know me of on or please show tell that the these this to was were what when where which who why with would you".split())


def _words(text):
    # Preserve combining marks in Indic and other multilingual search terms.
    normalized = unicodedata.normalize("NFC", text).casefold()
    return "".join(c if c.isalnum() or unicodedata.category(c).startswith("M") else " "
                   for c in normalized).split()


def search_terms(question):
    words = _words(question)
    return list(dict.fromkeys(w for w in words if w not in _STOP and 0 < len(w) <= 80))[:32]


async def _keywords(owner, ready, partial, terms, limit):
    if not terms:
        return []
    visibility = [{"source_id": {"$in": ready}}] if ready else []
    visibility.extend({"source_id": sid, "chunk_index": {"$lt": published_count(src)}}
                      for sid, src in partial.items())
    query = {**owner, "$text": {"$search": " ".join(terms)}, "$or": visibility}
    projection = {"_id": 0, "parent_id": 1, "source_id": 1, "rank": {"$meta": "textScore"}}
    cursor = mongo_manager.db.document_chunks.find(query, projection)
    cursor = cursor.sort([("rank", {"$meta": "textScore"}), ("parent_id", 1)])
    return await cursor.limit(limit).max_time_ms(4000).to_list(limit)


async def _semantic(question, namespace, ready, partial, limit):
    filters = [{"source_id": {"$in": ready[i:i+1000]}} for i in range(0, len(ready), 1000)]
    filters.extend({"$and": [{"source_id": {"$eq": sid}}, {"chunk_index": {"$lt": src["embedded"]}}]}
                   for sid, src in partial.items() if src.get("embedded"))
    if not filters:
        return []
    vector = await embedding_service.embed_query(question)
    hits = await pinecone_manager.query_vectors(
        namespace=namespace, query_vector=vector, top_k=limit,
        metadata_filter=filters[0] if len(filters) == 1 else {"$or": filters},
    )
    return [hit for hit in hits if float(hit.get("score", 0)) >= 0.25]


async def hybrid_search(req, owner, namespace, ready, partial):
    if not ready and not partial:
        return []
    terms = search_terms(req.question)
    limit = min(60, max(12, req.top_k * 3))
    dense, lexical = await asyncio.gather(
        asyncio.wait_for(_semantic(req.question, namespace, ready, partial, limit), 15),
        _keywords(owner, ready, partial, terms, limit),
        return_exceptions=True,
    )
    if isinstance(dense, Exception):
        logger.warning("Vector search unavailable (%s)", type(dense).__name__)
        if isinstance(lexical, Exception):
            raise SearchUnavailable("Document search is temporarily unavailable. Please retry.")
        dense = []
    if isinstance(lexical, Exception):
        logger.warning("Keyword search unavailable (%s)", type(lexical).__name__)
        if not dense:
            raise SearchUnavailable("Document search is temporarily unavailable. Please retry.")
        lexical = []

    # Reciprocal rank fusion keeps text scores and cosine scores on independent scales.
    candidates = {}
    for hits in (dense, lexical):
        seen = set()
        for rank, hit in enumerate(hits, 1):
            key = (hit.get("source_id"), hit.get("parent_id"))
            if not all(key) or key in seen:
                continue
            seen.add(key)
            item = candidates.setdefault(key, {**hit, "fusion": 0.0})
            item["fusion"] += 1 / (60 + rank)
    return sorted(candidates.values(), key=lambda hit: -hit["fusion"])


def rerank(question, matches, evidence):
    terms = set(search_terms(question))
    wants_figure = bool(terms & {"diagram", "image", "figure", "chart", "graph", "illustration", "images", "figures"})
    ranked = []
    for hit in matches:
        raw = evidence.get(hit["parent_id"])
        if not raw or raw["source_id"] != hit["source_id"]:
            continue
        words = set(_words(raw.get("raw_content", "")))
        coverage = len(terms & words) / max(1, len(terms))
        boost = 0.35 if wants_figure and raw.get("kind") == "image" else 0
        rank = hit["fusion"] * 61 + coverage * 0.65 + boost
        ranked.append((rank, hit))
    return [hit for _, hit in sorted(ranked, key=lambda pair: -pair[0])]
