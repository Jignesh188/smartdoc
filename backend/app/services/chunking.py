from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import dataclass, field


from app.core.config import get_settings
from app.services.pdf_parser import ExtractedElement, detect_language_safe

URL_REGEX = re.compile(r"https?://[^\s<>\"'\)\]]+", re.IGNORECASE)


@dataclass
class ChunkRecord:
    parent_id: str
    kind: str  # "text" | "table" | "image"
    page_number: int
    chunk_index: int
    text_for_embedding: str
    raw_content: str
    language: str
    token_estimate: int
    extracted_links: list[str] = field(default_factory=list)
    image_hash: str = ""
    table_id: str = ""
    section: str = ""
    continuation: bool = False


def _stable_id(*parts: object) -> str:
    raw = "|".join(str(p) for p in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def normalize_unicode_nfc(text: str) -> str:
    """Normalizes Indic & multilingual Unicode scripts (e.g. Gujarati, Devanagari) to NFC."""
    return unicodedata.normalize("NFC", text).strip()


def _links(piece: str, annotations: set[str]) -> list[str]:
    urls = {u.rstrip(".,;") for u in URL_REGEX.findall(piece) if len(u) <= 2048}
    return sorted(urls | annotations)[:50]


def build_multimodal_chunks(
    source_id: str,
    content_hash: str,
    elements: list[ExtractedElement],
    image_captions: dict[str, str],
) -> list[ChunkRecord]:
    """
    Converts extracted PDF text, Markdown tables, and captioned images into
    link-aware, multilingual ChunkRecords with deterministic parent_id keys.
    """
    settings = get_settings()
    from langchain_text_splitters import RecursiveCharacterTextSplitter

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=settings.CHUNK_SIZE,
        chunk_overlap=settings.CHUNK_OVERLAP,
        separators=["\n\n", "\n", "। ", ". ", "? ", "! ", " ", ""],
    )

    chunks: list[ChunkRecord] = []
    chunk_idx = 0

    last_page = None
    for elem in elements:
        if elem.page_number != last_page:
            last_page = elem.page_number
            page_start = chunk_idx
        # Visible URLs belong to their own fragment. Preserve embedded PDF
        # hyperlinks whose destination isn't present in the displayed text.
        annotations = {link for link in elem.links if link not in elem.content}
        if elem.kind == "text":
            normalized = normalize_unicode_nfc(elem.content)
            if not normalized:
                continue
            pieces = splitter.split_text(normalized)
            for index, piece in enumerate(pieces):
                piece_clean = piece.strip()
                if not piece_clean:
                    continue
                links = _links(piece_clean, annotations if index == 0 else set())
                parent_id = _stable_id(source_id, content_hash, "text", elem.page_number, chunk_idx - page_start)
                chunks.append(
                    ChunkRecord(
                        parent_id=parent_id,
                        kind="text",
                        page_number=elem.page_number,
                        chunk_index=chunk_idx,
                        text_for_embedding=(elem.context + "\n" if elem.context and not piece_clean.startswith(elem.context) else "") + piece_clean,
                        raw_content=piece_clean,
                        section=elem.context,
                        language=elem.language,
                        token_estimate=max(1, len(piece_clean) // 4),
                        extracted_links=links,
                    )
                )
                chunk_idx += 1

        elif elem.kind == "table":
            normalized = normalize_unicode_nfc(elem.content)
            if not normalized:
                continue
            rows = normalized.splitlines()
            header = rows[:2]
            group = []
            table_pieces = []
            length = sum(len(r)+1 for r in header)
            for row in rows[2:]:
                if group and length+len(row) > settings.CHUNK_SIZE:
                    table_pieces.append("\n".join(header+group))
                    group = []
                    length = sum(len(r)+1 for r in header)
                group.append(row)
                length += len(row)+1
            table_pieces.append("\n".join(header+group))
            table_id = _stable_id(source_id, "table", elem.page_number, chunk_idx-page_start)
            bounded = []
            for table in table_pieces:
                if len(table) <= settings.CHUNK_SIZE:
                    bounded.append((table, False))
                else:
                    bounded.extend((part, i > 0) for i, part in enumerate(splitter.split_text(table)))
            for piece, continuation in bounded:
                parent_id = _stable_id(source_id, content_hash, "table", elem.page_number, chunk_idx - page_start)
                chunks.append(
                    ChunkRecord(
                        parent_id=parent_id,
                        kind="table",
                        page_number=elem.page_number,
                        chunk_index=chunk_idx,
                        table_id=table_id,
                        continuation=continuation,
                        text_for_embedding=f"Table {elem.context}\n{piece}",
                        raw_content=piece,
                        section=elem.context,
                        language=elem.language,
                        token_estimate=max(1, len(piece) // 4),
                        extracted_links=_links(piece, annotations),
                    )
                )
                chunk_idx += 1

        elif elem.kind == "image":
            if elem.image_hash not in image_captions:
                continue
            caption = normalize_unicode_nfc(image_captions[elem.image_hash])
            if not caption:
                raise ValueError("Missing image caption")
            for i, piece in enumerate(splitter.split_text(caption)):
                parent_id = _stable_id(source_id, content_hash, "image", elem.page_number, elem.image_hash, i)
                chunks.append(ChunkRecord(
                    parent_id=parent_id, kind="image", page_number=elem.page_number,
                    chunk_index=chunk_idx, section=elem.context, continuation=i > 0,
                    text_for_embedding=f"Image description {elem.context}\n{piece}",
                    raw_content=piece, language=detect_language_safe(piece),
                    token_estimate=max(1, len(piece) // 4), extracted_links=_links(piece, annotations),
                    image_hash=elem.image_hash,
                ))
                chunk_idx += 1

    return chunks
