"""Explicit allowlists for public source and upload metadata."""
from typing import Any

from app.models.schemas import SourceOut


def source_out(doc: dict[str, Any]) -> SourceOut:
    return SourceOut(
        id=doc["_id"],
        workspace_id=doc["workspace_id"],
        user_id=doc["user_id"],
        source_type=doc.get("source_type", "pdf"),
        source_url=doc.get("source_url"),
        title=doc["title"],
        original_filename=doc["original_filename"],
        file_size_bytes=doc["file_size_bytes"],
        page_count=doc.get("page_count", 0),
        tokens=doc.get("tokens", 0),
        detected_language=doc.get("detected_language", "en"),
        status=doc["status"],
        warnings=doc.get("warnings", []) + (
            [f"Unreadable image regions skipped: {doc['skipped_renders']}."] if doc.get("skipped_renders") else []),
        pending_images=len(doc.get("caption_jobs", [])),
        delete_at=doc.get("delete_at"),
        error_message=doc.get("error_message"),
        chunk_count=doc.get("chunk_count", 0),
        text_chunk_count=doc.get("text_chunk_count", 0),
        table_chunk_count=doc.get("table_chunk_count", 0),
        image_chunk_count=doc.get("image_chunk_count", 0),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )
