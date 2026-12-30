"""Async Firecrawl single-page scraper with Markdown-structured LangChain chunking.

Stores zero local files: scraped Markdown, extracted links, image references,
and metadata are chunked in memory, embedded in batches, and persisted directly
to MongoDB Atlas and Pinecone using the existing workspace RAG schema.
"""
from __future__ import annotations

import asyncio
import hashlib
import re
import uuid
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.core.rate_limit import enforce_rate_limit
from app.core.vector_store import pinecone_manager
from app.services.chunking import ChunkRecord, _stable_id, normalize_unicode_nfc
from app.services.embeddings import embedding_service
from app.services.pdf_limits import provider_budget, ModelLimit, ModelUnavailable
from app.services.pdf_parser import detect_language_safe
from app.services.public_html import read_public_html
from app.services.pdf_storage import (
    RETENTION, cleanup, is_searchable, now, remove_source, schedule_cleanup,
    touch_workspace, transaction, unexpired,
)

logger = get_logger("link_scraper")

FIRECRAWL_SCRAPE_URL = "https://api.firecrawl.dev/v2/scrape"
MAX_MARKDOWN_CHARS = 500_000
MAX_LINKS_STORED = 200
MAX_IMAGES_STORED = 100
MAX_CHUNK_LINKS = 50
MAX_URL_CHUNKS = 512
PDF_PAGE_LIMIT = 20

_MD_IMAGE_RE = re.compile(r"!\[[^\]]*\]\(([^)\s]+)(?:\s+[\"'][^\"']*[\"'])?\)")
_MD_LINK_RE = re.compile(r"(?<!!)\[[^\]]*\]\(([^)\s]+)(?:\s+[\"'][^\"']*[\"'])?\)")
_BARE_URL_RE = re.compile(r"https?://[^\s<>\"'\)\]]+", re.IGNORECASE)
_TABLE_SEP_RE = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$", re.MULTILINE)


class LinkScrapeError(RuntimeError):
    """User-safe error raised when Firecrawl scraping or URL indexing fails."""


@dataclass
class ScrapedPage:
    url: str
    domain: str
    title: str
    description: str
    markdown: str
    links: list[str] = field(default_factory=list)
    images: list[str] = field(default_factory=list)
    language: str = "en"
    warnings: list[str] = field(default_factory=list)
    reader_chars: int = 0


def _web_excerpt(text: str) -> str:
    """Keep small pages intact and bound expensive work before Markdown parsing."""
    settings = get_settings()
    # Estimate unique text per embedding batch after accounting for overlap.
    stride = settings.CHUNK_SIZE - settings.CHUNK_OVERLAP
    batch_chars = settings.CHUNK_SIZE + (settings.EMBEDDING_BATCH_SIZE - 1) * stride
    if len(text) <= min(2 * batch_chars, MAX_MARKDOWN_CHARS):
        return text
    end = min(len(text) // 2, 4 * batch_chars, MAX_MARKDOWN_CHARS)
    # Prefer whole sections, rows and sentences near the target. A long line
    # without word breaks (e.g. CJK text) still gets a bounded excerpt.
    start = end * 9 // 10
    for separators in (("\n\n",), ("\n",), (". ", "? ", "! ", "।", "。", "！", "？"), (" ", "\t")):
        cut = max(text.rfind(sep, start, end) for sep in separators)
        if cut >= 0:
            end = cut + 1
            break
    return text[:end].rstrip()


def _safe_absolute_url(candidate: str, base_url: str) -> str | None:
    cleaned = (candidate or "").strip().rstrip(".,;")
    if not cleaned or len(cleaned) > 2048:
        return None
    if cleaned.startswith(("data:", "javascript:", "mailto:", "tel:", "#")):
        return None
    try:
        absolute = urljoin(base_url, cleaned)
        parts = urlsplit(absolute)
    except ValueError:
        return None
    if parts.scheme.lower() not in {"http", "https"} or not parts.hostname:
        return None
    return absolute


def _extract_links_and_images(
    markdown: str,
    base_url: str,
    extra_links: list[str] | None = None,
) -> tuple[list[str], list[str]]:
    """Extract links and image URLs preserving exact top-to-bottom page order."""
    links: dict[str, None] = {}
    images: dict[str, None] = {}

    for match in _MD_IMAGE_RE.findall(markdown):
        abs_url = _safe_absolute_url(match, base_url)
        if abs_url:
            images.setdefault(abs_url, None)

    for match in _MD_LINK_RE.findall(markdown):
        abs_url = _safe_absolute_url(match, base_url)
        if abs_url:
            links.setdefault(abs_url, None)

    for match in _BARE_URL_RE.findall(markdown):
        abs_url = _safe_absolute_url(match, base_url)
        if abs_url:
            links.setdefault(abs_url, None)

    for raw in extra_links or []:
        if isinstance(raw, str):
            abs_url = _safe_absolute_url(raw, base_url)
            if abs_url:
                links.setdefault(abs_url, None)

    return list(links)[:MAX_LINKS_STORED], list(images)[:MAX_IMAGES_STORED]


def _chunk_links_and_images(piece: str, base_url: str) -> tuple[list[str], list[str]]:
    links, images = _extract_links_and_images(piece, base_url)
    combined: dict[str, None] = {}
    for u in links:
        combined.setdefault(u, None)
    for u in images:
        combined.setdefault(u, None)
    return list(combined)[:MAX_CHUNK_LINKS], images[:MAX_CHUNK_LINKS]


class _ReaderUnavailable(LinkScrapeError):
    """Transient failure eligible for a static HTML fallback."""


async def _request_firecrawl(url: str, pdf: bool) -> dict:
    """Call Firecrawl REST API asynchronously for a single webpage."""
    settings = get_settings()
    api_key = settings.FIRECRAWL_API_KEY.strip()
    if not api_key:
        raise LinkScrapeError("Link scraping is not configured (missing FIRECRAWL_API_KEY).")

    timeout_seconds = max(5, int(settings.FIRECRAWL_TIMEOUT_SECONDS))
    if pdf:
        timeout_seconds = max(timeout_seconds, 65)
    payload = {
        "url": url,
        "formats": ["markdown"] if pdf else ["markdown", "links"],
        "onlyMainContent": True,
        "timeout": (timeout_seconds - 2) * 1000,
        "parsers": [{"type": "pdf", "mode": "auto", "maxPages": PDF_PAGE_LIMIT}, "image"],
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(timeout_seconds, connect=10.0)) as client:
            await provider_budget("FIRECRAWL", get_settings().FIRECRAWL_RPM)
            response = await client.post(FIRECRAWL_SCRAPE_URL, json=payload, headers=headers)
    except ModelLimit:
        raise LinkScrapeError("The shared link reader is busy. Please retry in a minute.") from None
    except httpx.TimeoutException as exc:
        logger.warning("Firecrawl timeout for url_hash=%s", hashlib.sha256(url.encode()).hexdigest()[:12])
        raise _ReaderUnavailable("The page took too long to load.") from exc
    except httpx.HTTPError as exc:
        logger.warning("Firecrawl HTTP error (%s)", type(exc).__name__)
        raise _ReaderUnavailable("The link reader could not connect.") from exc

    status = response.status_code
    if status != 200:
        logger.warning("Firecrawl returned HTTP %d", status)
        if status in (408, 504):
            raise _ReaderUnavailable("The page took too long to load.")
        if status in (500, 502, 503):
            raise _ReaderUnavailable("The link reader could not load this page.")
        if status in (401, 403):
            raise LinkScrapeError("Link scraping credentials were rejected. Check FIRECRAWL_API_KEY.")
        if status == 402:
            raise LinkScrapeError("Firecrawl quota or credits have been exhausted.")
        if status == 404:
            raise LinkScrapeError("That webpage could not be found.")
        if status == 410:
            raise LinkScrapeError("The scraping endpoint is deprecated or unavailable (HTTP 410).")
        if status == 429:
            raise LinkScrapeError("Scraping rate limit reached. Please wait a moment and try again.")
        raise LinkScrapeError("Could not scrape that webpage right now. Please try again.")

    try:
        body = response.json()
    except ValueError as exc:
        raise LinkScrapeError("Received an invalid response from the scraping service.") from exc

    data = body.get("data") if isinstance(body, dict) else None
    if not isinstance(data, dict):
        raise LinkScrapeError("No webpage content was returned.")

    metadata = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
    status_code = str(metadata.get("statusCode", "200"))
    if status_code.isdigit() and int(status_code) >= 400:
        raise LinkScrapeError(f"The source returned HTTP {status_code}. Check that the link is public and still available.")
    return data


async def scrape_url_with_firecrawl(url: str) -> ScrapedPage:
    pdf = urlsplit(url).path.lower().endswith(".pdf")
    warnings = []
    try:
        data = await _request_firecrawl(url, pdf)
    except _ReaderUnavailable as exc:
        if pdf:
            raise LinkScrapeError(f"{exc} Try uploading the PDF directly.") from None
        try:
            data = await read_public_html(url)
        except (TimeoutError, OSError, ValueError, LookupError, httpx.HTTPError, httpx.InvalidURL):
            data = None
        if not data:
            raise LinkScrapeError(
                f"{exc} Check the link or paste the relevant text into chat."
            ) from None
        warnings.append("Read the static webpage. Content loaded by JavaScript may be missing.")
        if data.get("partial_html"):
            warnings.append("The HTML download reached its size limit. Only the opening portion was read.")
    metadata = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
    pdf = pdf or "pdf" in str(metadata.get("contentType", "")).lower()
    if pdf:
        warnings.append(f"Linked PDFs are read up to page {PDF_PAGE_LIMIT}.")
    raw_markdown = data.get("markdown") or ""
    if not isinstance(raw_markdown, str):
        raw_markdown = ""
    markdown = raw_markdown.replace("\x00", "").strip()
    if not markdown:
        if pdf:
            raise LinkScrapeError("No readable PDF text was returned. Try uploading the PDF directly.")
        raise LinkScrapeError("No readable Markdown content was found on that webpage.")
    reader_chars = len(markdown)
    markdown = markdown[:MAX_MARKDOWN_CHARS] if pdf else _web_excerpt(markdown)
    if len(markdown) < reader_chars:
        warnings.append(
            f"Only the first {len(markdown):,} of {reader_chars:,} characters returned by the reader "
            "were saved. Later content is not searchable."
        )

    parts = urlsplit(url)
    domain = (parts.hostname or url).lower()
    raw_title = str(metadata.get("title") or metadata.get("ogTitle") or "").strip()
    title = raw_title[:200] if raw_title else domain
    description = str(metadata.get("description") or metadata.get("ogDescription") or "").strip()[:500]
    raw_links = data.get("links") if isinstance(data.get("links"), list) else []
    if len(markdown) < reader_chars and not pdf:
        # Provider-wide links can belong to the omitted part of the page.
        raw_links = []

    links, images = await asyncio.to_thread(_extract_links_and_images, markdown, url, raw_links)
    language = await asyncio.to_thread(detect_language_safe, markdown[:4000])

    logger.info(
        "Scraped webpage domain=%s chars=%d links=%d images=%d",
        domain, len(markdown), len(links), len(images),
    )
    return ScrapedPage(
        url=url,
        domain=domain,
        title=title,
        description=description,
        markdown=markdown,
        links=links,
        images=images,
        language=language,
        warnings=warnings,
        reader_chars=reader_chars,
    )


def _is_markdown_table(text: str) -> bool:
    return "|" in text and bool(_TABLE_SEP_RE.search(text))


def chunk_scraped_markdown(
    source_id: str,
    content_hash: str,
    scraped: ScrapedPage,
) -> list[ChunkRecord]:
    """Split scraped Markdown using LangChain MarkdownHeaderTextSplitter + RecursiveCharacterTextSplitter."""
    settings = get_settings()
    from langchain_text_splitters import MarkdownHeaderTextSplitter, RecursiveCharacterTextSplitter

    md_splitter = MarkdownHeaderTextSplitter(
        headers_to_split_on=[
            ("#", "h1"),
            ("##", "h2"),
            ("###", "h3"),
            ("####", "h4"),
        ],
        strip_headers=False,
    )
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        separators=["\n\n", "\n", "। ", ". ", "? ", "! ", " ", ""],
    )

    header_docs = md_splitter.split_text(scraped.markdown)
    if not header_docs:
        raw_sections = [("", scraped.markdown)]
    else:
        raw_sections = []
        for doc in header_docs:
            meta = doc.metadata or {}
            section = " > ".join(
                str(meta[k]).strip()
                for k in ("h1", "h2", "h3", "h4")
                if meta.get(k) and str(meta[k]).strip()
            )
            raw_sections.append((section, doc.page_content))

    # Pack heading-heavy pages before splitting to avoid one embedding per tiny heading.
    if len(raw_sections) > max(32, len(scraped.markdown) // settings.CHUNK_SIZE * 2):
        raw_sections = [("", scraped.markdown)]
    chunks: list[ChunkRecord] = []
    chunk_idx = 0
    for section, body in raw_sections:
        normalized = normalize_unicode_nfc(body)
        if not normalized:
            continue
        pieces = text_splitter.split_text(normalized)
        for piece in pieces:
            piece_clean = piece.strip()
            if not piece_clean:
                continue
            if chunk_idx >= MAX_URL_CHUNKS:
                scraped.warnings.append("Only the first part of this long source was indexed.")
                return chunks
            kind = "table" if _is_markdown_table(piece_clean) else "text"
            extracted_links, _ = _chunk_links_and_images(piece_clean, scraped.url)
            header_prefix = f"Source: {scraped.title}\n"
            if section:
                header_prefix += f"Section: {section[:200]}\n"
            parent_id = _stable_id(source_id, content_hash, "url", chunk_idx)
            chunks.append(
                ChunkRecord(
                    parent_id=parent_id,
                    kind=kind,
                    page_number=1,
                    chunk_index=chunk_idx,
                    text_for_embedding=header_prefix + piece_clean,
                    raw_content=piece_clean,
                    language=scraped.language,
                    token_estimate=max(1, len(piece_clean) // 4),
                    extracted_links=extracted_links,
                    section=section,
                )
            )
            chunk_idx += 1

    return chunks


async def _embed_url(texts: list[str], deadline: float) -> list[list[float]]:
    """Keep completed batches and leave time for vector verification and publication."""
    size = get_settings().EMBEDDING_BATCH_SIZE
    vectors = []
    try:
        async with asyncio.timeout_at(deadline):
            for start in range(0, len(texts), size):
                batch = texts[start:start + size]
                if start:
                    await asyncio.sleep(0.5)
                try:
                    result = await embedding_service.embed_passages(batch)
                except ModelLimit:
                    await asyncio.sleep(4)
                    result = await embedding_service.embed_passages(batch)
                vectors.extend(result)
    except (ModelLimit, ModelUnavailable, TimeoutError) as exc:
        if not vectors:
            raise LinkScrapeError("The link was read, but indexing is temporarily unavailable. Please retry later.") from exc
        logger.warning("Partial URL embeddings: %d/%d (%s)", len(vectors), len(texts), type(exc).__name__)
    return vectors


async def ingest_url_source(
    url: str,
    user_id: str,
    workspace_id: str,
    namespace: str,
) -> dict[str, Any]:
    """
    Scrape (or reuse cached) webpage, chunk Markdown, embed in batches,
    and persist to MongoDB Atlas and Pinecone.

    Returns a summary dict:
        {"source_id", "title", "url", "domain", "description", "chunk_count",
         "table_count", "link_count", "image_count", "reused"}
    """
    db = mongo_manager.db
    content_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()
    owner = {"user_id": user_id, "workspace_id": workspace_id}

    existing = await db.sources.find_one(
        {**owner, "content_hash": content_hash, **unexpired()},
        {"raw_markdown": 0, "extracted_links": 0, "extracted_images": 0},
    )
    if existing and is_searchable(existing):
        key = {**owner, "source_id": existing["_id"]}
        counts = await asyncio.gather(*(coll.count_documents(key) for coll in
                                       (db.raw_evidence, db.document_chunks)))
        if not existing.get("chunk_count") or any(n != existing["chunk_count"] for n in counts):
            await remove_source(existing["_id"], user_id)
            existing = None
    if existing and is_searchable(existing):
        return {
            "source_id": existing["_id"],
            "title": existing.get("title", url),
            "url": existing.get("source_url", url),
            "domain": existing.get("domain", urlsplit(url).hostname or url),
            "description": existing.get("description", ""),
            "chunk_count": existing.get("chunk_count", 0),
            "table_count": existing.get("table_chunk_count", 0),
            "link_count": existing.get("link_count", 0),
            "image_count": existing.get("image_count", 0),
            "warnings": existing.get("warnings", []),
            "reused": True,
        }

    source_id = f"src_{uuid.uuid4().hex[:16]}"
    pending = {"_id": source_id, "status": "processing"}

    async def reserve(session):
        await touch_workspace(owner, session)
        await db.sources.update_one(
            {**owner, "content_hash": content_hash, "delete_at": {"$lte": now()}},
            {"$set": {"content_hash": "expired_" + source_id}}, session=session)
        await db.sources.insert_one({**owner, **pending, "namespace": namespace,
            "source_type": "url", "content_hash": content_hash, "created_at": now(),
            "delete_at": now() + timedelta(minutes=6)}, session=session)

    try:
        await transaction(reserve)
    except DuplicateKeyError:
        raise LinkScrapeError("This webpage is already being indexed. Please retry shortly.") from None

    try:
        async with asyncio.timeout(245):
            return await _publish_url(url, owner, namespace, source_id, content_hash, pending)
    except (Exception, asyncio.CancelledError) as exc:
        async def discard(session):
            failed = await db.sources.find_one_and_delete(pending, session=session)
            if failed:
                await schedule_cleanup(failed, session)
        await transaction(discard)
        await cleanup(source_id)
        if isinstance(exc, TimeoutError):
            raise LinkScrapeError("Indexing timed out. Try a shorter page or upload the PDF directly.") from exc
        raise


async def _publish_url(url, owner, namespace, source_id, content_hash, pending):
    db = mongo_manager.db
    user_id, workspace_id = owner["user_id"], owner["workspace_id"]
    deadline = asyncio.get_running_loop().time() + 185
    # Rate limit only when an actual Firecrawl scrape is needed.
    await enforce_rate_limit("link_scrape", user_id, max_requests=5, window_seconds=60)

    scraped = await scrape_url_with_firecrawl(url)

    chunks = await asyncio.to_thread(chunk_scraped_markdown, source_id, content_hash, scraped)
    if not chunks:
        raise LinkScrapeError("No searchable content could be extracted from that webpage.")

    texts = list(dict.fromkeys(c.text_for_embedding for c in chunks))
    embeddings = await _embed_url(texts, deadline)
    by_text = dict(zip(texts[:len(embeddings)], embeddings, strict=True))
    if len(embeddings) < len(texts):
        total = len(chunks)
        chunks = [c for c in chunks if c.text_for_embedding in by_text]
        scraped.warnings.append(f"Indexing stopped early. Only {len(chunks)} of {total} sections are searchable.")
    vectors = [by_text[c.text_for_embedding] for c in chunks]

    created_at = now()
    delete_at = created_at + RETENTION
    table_count = sum(1 for c in chunks if c.kind == "table")
    text_count = sum(1 for c in chunks if c.kind == "text")
    total_tokens = sum(c.token_estimate for c in chunks)

    source_doc: dict[str, Any] = {
        "_id": source_id,
        "user_id": user_id,
        "workspace_id": workspace_id,
        "namespace": namespace,
        "source_type": "url",
        "source_url": scraped.url,
        "domain": scraped.domain,
        "title": scraped.title,
        "description": scraped.description,
        "original_filename": scraped.url,
        "file_size_bytes": len(scraped.markdown.encode("utf-8")),
        "content_hash": content_hash,
        "page_count": 1,
        "tokens": total_tokens,
        "detected_language": scraped.language,
        "status": "indexed",
        "warnings": scraped.warnings,
        "chunk_count": len(chunks),
        "text_chunk_count": text_count,
        "table_chunk_count": table_count,
        "image_chunk_count": 0,
        "link_count": len(scraped.links),
        "image_count": len(scraped.images),
        "raw_markdown": scraped.markdown,
        "reader_chars": scraped.reader_chars,
        "saved_chars": len(scraped.markdown),
        "extracted_links": scraped.links,
        "extracted_images": scraped.images,
        "wrote_vectors": True,
        "created_at": created_at,
        "updated_at": created_at,
        "delete_at": delete_at,
    }

    pinecone_records = []
    raw_docs = []
    chunk_docs = []
    for c, vec in zip(chunks, vectors):
        vector_id = f"vec_{c.parent_id}"
        pinecone_records.append(
            {
                "id": vector_id,
                "values": vec,
                "metadata": {
                    "source_id": source_id,
                    "workspace_id": workspace_id,
                    "parent_id": c.parent_id,
                    "page_number": 1,
                    "kind": c.kind,
                    "source_type": "url",
                    "source_url": scraped.url,
                    "domain": scraped.domain,
                    "section": (c.section or "")[:200],
                },
            }
        )
        raw_docs.append(
            {
                "_id": f"raw_{c.parent_id}",
                "parent_id": c.parent_id,
                "source_id": source_id,
                "source_title": scraped.title,
                "source_type": "url",
                "source_url": scraped.url,
                "domain": scraped.domain,
                "user_id": user_id,
                "workspace_id": workspace_id,
                "kind": c.kind,
                "page_number": 1,
                "chunk_index": c.chunk_index,
                "section": c.section,
                "raw_content": c.raw_content,
                "image_url": None,
                "language": c.language,
                "extracted_links": c.extracted_links,
                "created_at": created_at,
            }
        )
        chunk_docs.append(
            {
                "_id": f"chk_{c.parent_id}",
                "pinecone_vector_id": vector_id,
                "parent_id": c.parent_id,
                "source_id": source_id,
                "source_type": "url",
                "source_url": scraped.url,
                "user_id": user_id,
                "workspace_id": workspace_id,
                "kind": c.kind,
                "page_number": 1,
                "chunk_index": c.chunk_index,
                "content": c.raw_content,
                "language": c.language,
                "token_count": c.token_estimate,
                "created_at": created_at,
            }
        )

    await asyncio.to_thread(pinecone_manager.ensure_index, len(vectors[0]), upload=True)
    marked = await db.sources.update_one(pending, {"$set": {"wrote_vectors": True}})
    if not marked.matched_count:
        raise LinkScrapeError("Source removed during indexing.")
    for start in range(0, len(pinecone_records), 64):
        batch = pinecone_records[start:start+64]
        await pinecone_manager.upsert_vectors(namespace, batch)
        if not await pinecone_manager.visible(namespace, batch):
            raise LinkScrapeError("Could not verify webpage indexing.")

    async def publish(session):
        await touch_workspace(owner, session)
        result = await db.sources.replace_one(pending, source_doc, session=session)
        if not result.matched_count:
            raise LinkScrapeError("Source removed during indexing.")
        await db.raw_evidence.insert_many(raw_docs, session=session)
        await db.document_chunks.insert_many(chunk_docs, session=session)
    await transaction(publish)

    return {
        "source_id": source_id,
        "title": scraped.title,
        "url": scraped.url,
        "domain": scraped.domain,
        "description": scraped.description,
        "chunk_count": len(chunks),
        "table_count": table_count,
        "link_count": len(scraped.links),
        "image_count": len(scraped.images),
        "warnings": scraped.warnings,
        "reused": False,
    }
