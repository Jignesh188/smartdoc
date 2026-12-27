"""One awaited ingestion. Only verified sources are visible to retrieval."""
import asyncio
import hashlib
import math
import time
import uuid
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from datetime import timedelta

import httpx
from fastapi import HTTPException
from pinecone import NotFoundException, PineconeApiException
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.config import get_settings
from app.core.database import mongo_manager
from app.core.logger import get_logger
from app.core.vector_store import pinecone_manager
from app.services.chunking import build_multimodal_chunks
from app.services.embeddings import embedding_service, EmbeddingUnavailable
from app.services.pdf_limits import ModelUnavailable, ModelError
from app.services.pdf_parser import InvalidPDF, parse_pdf_multimodal
from app.services.pdf_storage import RETENTION, cleanup, now, schedule_cleanup, transaction
from app.services.vision_captioner import caption_single_image, valid_caption

logger = get_logger("pdf")
# Serialize MuPDF per process. Isolate preview rendering from long parses.
_previews = None
_parser = ThreadPoolExecutor(max_workers=1, thread_name_prefix="pdf")
PROCESS_SECONDS = 245


async def reserve(source):
    db = mongo_manager.db
    uid = source["user_id"]
    wid = source["workspace_id"]

    async def insert(session):
        workspace = await db.workspaces.find_one_and_update(
            {"_id": wid, "user_id": uid}, {"$inc": {"upload_revision": 1}}, session=session)
        if not workspace:
            raise HTTPException(404, "Workspace not found.")
        source["namespace"] = workspace["pinecone_namespace"]
        # Interrupted requests expire even when the platform kills the process.
        await db.sources.update_many(
            {"user_id": uid, "busy": True, "delete_at": {"$lte": now()}},
            {"$unset": {"busy": ""}}, session=session)
        key = {"workspace_id": wid, "user_id": uid, "content_hash": source["content_hash"]}
        previous = await db.sources.find_one(key, session=session)
        if previous:
            if previous["status"] == "failed" or previous.get("delete_at", now() + RETENTION) <= now():
                await db.sources.update_one({"_id": previous["_id"]},
                    {"$set": {"content_hash": previous["_id"]}}, session=session)
            elif previous["status"] == "pending" and previous.get("caption_jobs"):
                raise HTTPException(409, "PDF already saved. Image processing is pending.")
            elif previous["status"] == "indexed":
                raise HTTPException(409, "This PDF is already indexed in this workspace.")
            else:
                raise HTTPException(409, "This PDF is already being processed.")
        await db.sources.insert_one(source, session=session)

    try:
        await transaction(insert)
    except DuplicateKeyError:
        raise HTTPException(409, "Another PDF is being processed. Wait for it to finish.") from None


async def check_index():
    """Provision only on confirmed absence, before sending any PDF content."""
    try:
        await asyncio.wait_for(asyncio.to_thread(
            pinecone_manager.ensure_index, get_settings().PINECONE_DIMENSION, upload=True), 50)
    except NotFoundException:
        settings = get_settings()
        logger.warning("Pinecone index missing: %s", settings.PINECONE_INDEX_NAME)
        if settings.is_production:
            raise HTTPException(502, "Document indexing is unavailable. Contact the administrator.") from None
        raise HTTPException(502, f"Pinecone index not found: {settings.PINECONE_INDEX_NAME}. "
                            "Check the project key in backend/.env and restart FastAPI.") from None
    except PineconeApiException as exc:
        logger.warning("Pinecone preflight failed status=%s", exc.status)
        if exc.status in (401, 403):
            raise HTTPException(503, "Check Pinecone project access, index creation permission and quota.") from None
        raise HTTPException(503, "Pinecone could not prepare the document index.") from None
    except ValueError:
        raise HTTPException(502, "Check the Pinecone index dimension and metric.") from None
    except Exception as exc:
        logger.warning("Index connection failed (%s)", type(exc).__name__)
        raise HTTPException(503, "Cannot reach the Pinecone index. Check availability and access.") from None


_vision_slots_by_loop: dict[int, asyncio.Semaphore] = {}


def get_vision_slots() -> asyncio.Semaphore:
    """Return a per-event-loop semaphore sized from settings (safe across loops & tests)."""
    loop = asyncio.get_running_loop()
    key = id(loop)
    sem = _vision_slots_by_loop.get(key)
    if sem is None:
        sem = asyncio.Semaphore(get_settings().MAX_CONCURRENT_IMAGE_CAPTIONS)
        _vision_slots_by_loop[key] = sem
    return sem


async def describe(images, source):
    """Share a process-wide limit with repairs. Retain completed work at the deadline."""
    captions, errors = {}, {}
    if not images:
        return captions, errors
    settings = get_settings()
    try:
        async with asyncio.timeout(2):
            query = {"user_id": source["user_id"], "workspace_id": source["workspace_id"],
                     "delete_at": {"$gt": now()}, "image_hash": {"$in": list(images)},
                     "caption_model": settings.GOOGLE_VISION_MODEL, "caption": {"$exists": True}}
            async for row in mongo_manager.db.pdf_images.find(query, {"caption": 1, "image_hash": 1}):
                if valid_caption(row["caption"]):
                    captions[row["image_hash"]] = row["caption"]
    except (TimeoutError, PyMongoError):
        logger.warning("Caption cache unavailable")
    logger.info("Caption cache hits=%d total=%d", len(captions), len(images))
    if len(captions) == len(images):
        return captions, errors
    pending = iter([key for key in images if key not in captions])
    blocked = None
    async with httpx.AsyncClient(timeout=httpx.Timeout(40, connect=8)) as client:
        async def consume():
            nonlocal blocked
            for key in pending:
                elem = images[key]
                try:
                    async with get_vision_slots():
                        if blocked:
                            return
                        caption = await caption_single_image(client, elem.image_data, elem.page_number)
                    if not valid_caption(caption):
                        raise ModelUnavailable()
                    captions[key] = caption
                except Exception as exc:
                    code = getattr(exc, "status_code", None)
                    errors[key] = code or "unavailable"
                    if code in (401, 403, 404, 429, "config"):
                        blocked = code
                    logger.warning("Vision deferred page=%d cause=%s status=%s",
                                   elem.page_number, type(exc).__name__, code)

        try:
            async with asyncio.timeout(55):
                async with asyncio.TaskGroup() as group:
                    for _ in range(min(len(images)-len(captions), settings.MAX_CONCURRENT_IMAGE_CAPTIONS)):
                        group.create_task(consume())
        except TimeoutError:
            logger.warning("Vision time budget reached")
    for key in images.keys() - captions.keys():
        errors.setdefault(key, blocked or "timeout")
    return captions, errors


async def index_chunks(source, owner, chunks, *, lease=None):
    # Embed a repeated passage once, retaining each distinct page citation.
    grouped = {}
    for chunk in chunks:
        grouped.setdefault(chunk.text_for_embedding, []).append(chunk)
    texts = list(grouped)
    logger.info("Embedding plan chunks=%d unique_passages=%d", len(chunks), len(texts))
    size = get_settings().EMBEDDING_BATCH_SIZE
    namespace = source["namespace"]
    dimension = get_settings().PINECONE_DIMENSION
    raw, docs, records = [], [], []

    writes_started = False

    async def flush():
        nonlocal writes_started
        if lease:
            if not await mongo_manager.db.sources.find_one({**lease, "delete_at": {"$gt": now()}}, {"_id": 1}):
                raise HTTPException(409, "Caption repair no longer active.")
        elif not writes_started:
            pending = {"_id": source["_id"], "status": "processing"}
            result = await mongo_manager.db.sources.update_one(pending, {"$set": {"wrote_vectors": True}})
            if not result.matched_count:
                raise HTTPException(409, "Document removed during processing.")
            writes_started = True
        try:
            logger.info("Pinecone upsert started vectors=%d", len(records))
            count = await pinecone_manager.upsert_vectors(namespace, records)
            if count != len(records) or not await pinecone_manager.visible(namespace, records):
                raise HTTPException(502, "Pinecone could not verify all indexed evidence.")
        except NotFoundException:
            raise HTTPException(502, "Pinecone index not found. Check the index name and project key.") from None
        except ValueError:
            raise HTTPException(502, "Check the Pinecone index dimension and metric.") from None
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("Pinecone write failed (%s)", type(exc).__name__)
            raise HTTPException(502, "Pinecone indexing failed. Check index availability and access.") from None
        logger.info("Pinecone verified vectors=%d", count)
        records.clear()

    for start in range(0, len(texts), size):
        batch = texts[start:start+size]
        vectors = await embedding_service.embed_passages(batch)
        if len(vectors) != len(batch):
            raise EmbeddingUnavailable()
        for text, vector in zip(batch, vectors):
            if not vector or not any(vector) or not all(math.isfinite(x) for x in vector):
                raise EmbeddingUnavailable()
            dimension = dimension or len(vector)
            if len(vector) != dimension:
                raise HTTPException(502, "Google Gemini embedding dimension does not match the index configuration.")
            for chunk in grouped[text]:
                meta = {**owner, "parent_id": chunk.parent_id, "kind": chunk.kind,
                        "page_number": chunk.page_number, "chunk_index": chunk.chunk_index,
                        "language": chunk.language, "section": chunk.section, "document_name": source["title"]}
                if chunk.table_id:
                    meta["table_id"] = chunk.table_id
                image_id = url = None
                if chunk.image_hash:
                    image_id = source["_id"] + ":" + chunk.image_hash
                    url = f"/api/v1/sources/images/{owner['workspace_id']}/{source['_id']}/{chunk.image_hash}.jpg"
                    meta["image_reference"] = image_id
                shared = {**meta, "created_at": now(), "extracted_links": chunk.extracted_links}
                vector_id = "vec_" + chunk.parent_id
                raw.append({**shared, "_id": "raw_" + chunk.parent_id, "raw_content": chunk.raw_content,
                            "source_title": source["title"], "image_id": image_id, "image_url": url,
                            "continuation": chunk.continuation})
                docs.append({**shared, "_id": "chk_" + chunk.parent_id, "pinecone_vector_id": vector_id,
                             "content": text, "token_count": chunk.token_estimate})
                records.append({"id": vector_id, "values": vector, "metadata": meta})
                if len(records) == 64:
                    await flush()
    if records:
        await flush()
    return raw, docs


async def process_pdf(data, filename, uid, wid):
    # Check after request validation but before reserving a slot or parsing the PDF.
    start = time.monotonic()
    await check_index()
    checked_at = time.monotonic()
    db = mongo_manager.db
    sid = "src_" + uuid.uuid4().hex
    created = now()
    digest = hashlib.sha256(data).hexdigest()
    owner = {"user_id": uid, "workspace_id": wid}
    source = {**owner, "_id": sid, "title": filename, "original_filename": filename,
              "file_size_bytes": len(data), "content_hash": digest, "source_type": "pdf",
              "busy": True, "status": "processing", "created_at": created, "updated_at": created,
              "delete_at": created + timedelta(minutes=5)}
    owner["source_id"] = sid
    pending = {"_id": sid, "status": "processing"}
    published = False
    try:
        async with asyncio.timeout(PROCESS_SECONDS - (checked_at - start)):
            logger.info("PDF checking duplicate and reserving upload")
            await reserve(source)
            logger.info("PDF reservation acquired, parsing original")
            try:
                parsed = await asyncio.get_running_loop().run_in_executor(_parser, parse_pdf_multimodal, data, sid)
            except InvalidPDF:
                raise
            except (ValueError, RuntimeError, OSError):
                raise InvalidPDF("Unable to read the PDF content. Export a fresh copy.") from None
            images = {e.image_hash: e for e in parsed.elements if e.image_hash}
            parsed_at = time.monotonic()
            logger.info("PDF extracted pages=%d elements=%s unique_images=%d", parsed.page_count,
                        dict(Counter(e.kind for e in parsed.elements)), len(images))
            captions, errors = await describe(images, source)
            logger.info("PDF vision complete captions=%d, building semantic chunks", len(captions))
            captioned_at = time.monotonic()
            chunks = await asyncio.to_thread(build_multimodal_chunks, sid, digest, parsed.elements, captions)
            if not chunks and not errors:
                raise InvalidPDF("No readable evidence was found.")
            raw, docs = await index_chunks(source, owner, chunks)
            indexed_at = time.monotonic()
            counts = Counter(c.kind for c in chunks)
            expiry = now() + RETENTION
            fields = {"page_count": parsed.page_count, "detected_language": parsed.detected_language,
                      "chunk_count": len(chunks), "tokens": sum(c.token_estimate for c in chunks),
                      "status": "indexed" if chunks else "pending", "updated_at": now(), "delete_at": expiry,
                      **{kind+"_chunk_count": counts[kind] for kind in ("text", "table", "image")}}

            fields["skipped_renders"] = getattr(parsed, "skipped_renders", 0)
            if fields["skipped_renders"]:
                logger.warning("Unreadable image regions=%d", fields["skipped_renders"])
            if errors:
                from app.services.caption_recovery import schedule
                fields.update(schedule(errors, bool(chunks)))
            occurrences = {}
            for elem in parsed.elements:
                if elem.image_hash in errors:
                    occurrences.setdefault(elem.image_hash, []).append(
                        dict(page_number=elem.page_number, context=elem.context, links=elem.links))

            async def publish(session):
                result = await db.sources.update_one(pending, {"$set": fields, "$unset": {"busy": ""}}, session=session)
                if not result.matched_count:
                    raise HTTPException(409, "Document removed during processing.")
                await db.pdf_parts.insert_one({**owner, "_id": sid, "data": data, "delete_at": expiry}, session=session)
                if images:
                    await db.pdf_images.insert_many([
                        {**owner, "_id": sid+":"+key, "data": elem.image_data, "delete_at": expiry,
                         "image_hash": key, "caption_model": get_settings().GOOGLE_VISION_MODEL,
                         **({"caption": captions[key]} if key in captions else {"occurrences": occurrences[key]})}
                        for key, elem in images.items()], session=session)
                for collection, rows in ((db.raw_evidence, raw), (db.document_chunks, docs)):
                    if not rows:
                        continue
                    saved = await collection.insert_many(rows, session=session)
                    if not saved.acknowledged or len(saved.inserted_ids) != len(chunks):
                        raise HTTPException(503, "Document evidence could not be verified.")

            logger.info("MongoDB publishing original, images=%d evidence=%d chunks=%d", len(images), len(raw), len(docs))
            await transaction(publish)
            logger.info("MongoDB committed status=%s deferred_images=%d", fields["status"], len(errors))
            published = True
            logger.info("PDF pages=%d visuals=%d chunks=%d parse_with_admission=%.2fs index_check=%.2fs vision=%.2fs "
                        "chunk_and_index=%.2fs publish=%.2fs", parsed.page_count, len(images), len(chunks),
                        parsed_at-checked_at, checked_at-start, captioned_at-parsed_at, indexed_at-captioned_at,
                        time.monotonic()-indexed_at)
            return {**source, **fields}
    except HTTPException as exc:
        logger.warning("PDF processing rejected status=%d", exc.status_code)
        raise
    except InvalidPDF as exc:
        logger.warning("PDF validation failed")
        raise HTTPException(400, str(exc)) from None
    except TimeoutError:
        logger.warning("PDF processing timed out")
        raise HTTPException(504, "Document processing exceeded the available time.") from None
    except ModelError as exc:
        logger.warning("Model rejected request type=%s status=%s", type(exc).__name__, exc.status_code)
        if exc.status_code == 429:
            raise HTTPException(429, "Google embedding rate limit or quota reached. Try again later.") from None
        raise HTTPException(502, exc.message) from None
    except ModelUnavailable as exc:
        service = "Google Gemini embeddings" if isinstance(exc, EmbeddingUnavailable) else "Google Gemini vision"
        logger.warning("%s failed (%s)", service, exc.status_code)
        reason = "rate limit reached" if exc.status_code == 429 else exc.reason
        raise HTTPException(502, f"{service} {reason}.") from None
    except PyMongoError as exc:
        logger.warning("PDF storage failed (%s)", type(exc).__name__)
        raise HTTPException(503, "Document storage is unavailable.") from None
    finally:
        if not published:
            async def discard(session):
                failed = await db.sources.find_one_and_delete(pending, session=session)
                if failed:
                    await schedule_cleanup(failed, session)
            try:
                async with asyncio.timeout(12):
                    logger.info("Discarding incomplete PDF and releasing reservation")
                    await transaction(discard)
                    await cleanup(sid)
            except Exception as exc:
                logger.warning("PDF cleanup deferred %s (%s)", sid, type(exc).__name__)


def _render_page(data, page_number):
    import pymupdf
    from app.services.pdf_parser import render
    with pymupdf.open(stream=data, filetype="pdf") as pdf:
        page = pdf[page_number - 1]
        return render(page, page.rect)


async def preview_page(data, page_number):
    global _previews
    loop = asyncio.get_running_loop()
    try:
        if _previews is None:
            _previews = ProcessPoolExecutor(max_workers=1)
        return await loop.run_in_executor(_previews, _render_page, data, page_number)
    except (OSError, RuntimeError, ImportError):
        # Some serverless runtimes prohibit subprocesses.
        return await loop.run_in_executor(_parser, _render_page, data, page_number)
