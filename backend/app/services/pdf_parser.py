from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from io import BytesIO
import time
from functools import lru_cache
from typing import Any

import pymupdf as fitz
from langdetect import DetectorFactory, LangDetectException, detect
from PIL import Image

DetectorFactory.seed = 0


@dataclass
class ExtractedElement:
    kind: str  # "text" | "table" | "image"
    page_number: int
    content: str = ""
    image_data: bytes = b""
    image_hash: str = ""
    language: str = "en"
    links: list[str] = field(default_factory=list)
    context: str = ""


@dataclass
class ParsedPDFResult:
    page_count: int
    detected_language: str
    elements: list[ExtractedElement]
    skipped_renders: int = 0


def script_language(text):
    if re.search(r"[\u0a80-\u0aff]", text):
        return "gu"
    if re.search(r"[\u0900-\u097f]", text):
        return "hi"
    return None


def detect_language_safe(text: str, default: str = "en") -> str:
    cleaned = text.strip()
    script = script_language(cleaned)
    if script:
        return script
    if len(cleaned) < 20:
        return default
    try:
        return str(detect(cleaned))
    except LangDetectException:
        return default


def _table_to_markdown(rows: list[list[Any]]) -> str:
    if not rows:
        return ""
    cleaned_rows: list[list[str]] = []
    for row in rows:
        cleaned = [str(cell).replace("\n", " ").replace("|", "\\|").strip() if cell is not None else "" for cell in row]
        if any(cleaned):
            cleaned_rows.append(cleaned)
    if len(cleaned_rows) < 2:
        return ""

    col_count = max(len(r) for r in cleaned_rows)
    if col_count < 2:
        return ""
    padded = [r + [""] * (col_count - len(r)) for r in cleaned_rows]
    columns = [i for i in range(col_count) if any(row[i] for row in padded)]
    if len(columns) < 2:
        return ""
    padded = [[row[i] for i in columns] for row in padded]
    col_count = len(columns)
    header = "| " + " | ".join(padded[0]) + " |"
    separator = "| " + " | ".join(["---"] * col_count) + " |"
    body = ["| " + " | ".join(r) + " |" for r in padded[1:]]
    return "\n".join([header, separator, *body])


def _overlap_ratio(a: fitz.Rect, b: fitz.Rect) -> float:
    inter = a & b
    if inter.is_empty:
        return 0.0
    area_a = max(1.0, a.width * a.height)
    return (inter.width * inter.height) / area_a


class InvalidPDF(ValueError):
    """Safe diagnostic for the uploader."""


def render(page, rect, resolution=150 / 72):
    scale = min(resolution, 2000 / max(1, rect.width, rect.height))
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=rect, colorspace=fitz.csRGB)
    return pix.tobytes("jpeg")


def parse_pdf_multimodal(pdf: bytes, source_id: str) -> ParsedPDFResult:
    elements = []
    samples = []
    assets = {}
    language = lru_cache(maxsize=128)(detect_language_safe)
    deadline = time.monotonic() + 180
    skipped_renders = total_images = total_text = 0
    section = ""
    try:
        doc = fitz.open(stream=pdf, filetype="pdf")
    except (RuntimeError, ValueError, fitz.FileDataError) as exc:
        raise InvalidPDF("The PDF is damaged or unreadable.") from exc

    with doc:
        if doc.needs_pass:
            raise InvalidPDF("Remove the PDF password before uploading.")
        if doc.is_repaired or not len(doc):
            raise InvalidPDF("The PDF is damaged or contains no pages.")
        for page in doc:
            if time.monotonic() > deadline:
                raise TimeoutError()
            number = page.number + 1
            # Text, table and image boxes use unrotated page coordinates.
            page.set_rotation(0)
            annotations = [(a["from"], a["uri"]) for a in page.get_links()
                           if (a.get("uri") or "").startswith(("https://", "http://"))
                           and len(a["uri"]) <= 2048 and a.get("from")][:50]

            def links_in(box):
                return sorted({url for area, url in annotations if area.intersects(box)})

            images = page.get_image_info()
            if any(i["width"] * i["height"] > 32_000_000 for i in images):
                raise InvalidPDF("An embedded image exceeds the decoding limit.")
            blocks = page.get_text("dict", flags=fitz.TEXTFLAGS_TEXT)["blocks"]
            # Statistical detection is expensive per paragraph. Sample once per page,
            # with explicit Indic overrides for mixed-script pages.
            sample = " ".join(span["text"] for block in blocks[:12]
                              for line in block.get("lines", []) for span in line["spans"])[:1000]
            page_language = language(re.sub(r"\d+", "0", sample))
            if page_language in ("hi", "gu"):
                page_language = "en"
            drawings = page.get_drawings()
            if len(drawings) > 50000 or len(images) > 10000:
                raise InvalidPDF("Page graphics exceed the processing budget.")
            ordered = []
            tables = []
            if drawings and blocks and not (len(drawings) == 1 and len(drawings[0]["items"]) == 1
                                            and drawings[0]["items"][0][0] == "l"):
                try:
                    for table in page.find_tables().tables:
                        rows = table.extract()
                        if table.header.external and any(table.header.names):
                            rows.insert(0, table.header.names)
                        md = _table_to_markdown(rows)
                        if md:
                            rect = fitz.Rect(table.bbox)
                            tables.append(rect)
                            ordered.append((rect, ExtractedElement("table", number, md,
                                            language=script_language(md) or page_language, links=links_in(rect)), False))
                except Exception:
                    raise InvalidPDF(f"Table extraction failed on page {number}.") from None

            for block in blocks:
                lines = []
                heading = False
                for line in block.get("lines", []):
                    rect = fitz.Rect(line["bbox"])
                    if any(_overlap_ratio(rect, t) >= .65 for t in tables):
                        continue
                    spans = line["spans"]
                    lines.append("".join(s["text"] for s in spans).strip())
                    heading |= any(s["size"] >= 15 or s["flags"] & 16 for s in spans)
                text = "\n".join(lines).strip()
                if text:
                    box = fitz.Rect(block["bbox"])
                    element = ExtractedElement("text", number, text,
                        language=script_language(text) or page_language, links=links_in(box))
                    ordered.append((box, element, heading and len(text) <= 160))

            seen = set()

            def add_image(rect, info=None):
                nonlocal total_images, skipped_renders
                rect = rect & page.rect
                if rect.is_empty or min(rect.width, rect.height) < 2:
                    return
                # Clip as displayed, including masks and annotations. Keep scan detail.
                scale = 150 / 72
                if info:
                    scale = max(scale, info["width"] / rect.width, info["height"] / rect.height)
                for resolution in (scale, 1.0):
                    try:
                        data = render(page, rect, resolution)
                        digest = hashlib.sha256(data).hexdigest()
                        if digest in seen:
                            return
                        if digest not in assets:
                            with Image.open(BytesIO(data)) as im:
                                low, high = im.convert("L").getextrema()
                                if high - low < 4:
                                    return
                        break
                    except (RuntimeError, ValueError, OSError, OverflowError):
                        continue
                else:
                    skipped_renders += 1
                    return
                if digest not in assets:
                    total_images += len(data)
                    if total_images > 64 * 1024 * 1024 or len(data) > 4_000_000:
                        raise InvalidPDF("The decoded PDF images exceed the processing budget.")
                    assets[digest] = data
                seen.add(digest)
                ordered.append((rect, ExtractedElement("image", number, image_data=assets[digest],
                                image_hash=digest, links=links_in(rect)), False))

            for info in images:
                add_image(fitz.Rect(info["bbox"]), info)
            if drawings:
                for rect in page.cluster_drawings():
                    if any(_overlap_ratio(rect, t) >= .4 or _overlap_ratio(t, rect) >= .95 for t in tables):
                        continue
                    if any(_overlap_ratio(rect, fitz.Rect(i["bbox"])) > .95 for i in images):
                        continue
                    paths = [path for path in drawings if rect.contains(path["rect"])]
                    if len(paths) == 1 and len(paths[0]["items"]) == 1 and paths[0]["items"][0][0] in ("l", "re"):
                        continue
                    add_image(rect + (-12, -12, 12, 12))

            previous = None
            for rect, elem, heading in sorted(ordered, key=lambda item: (item[0].y0, item[0].x0)):
                if heading:
                    section = elem.content
                elem.context = section
                if elem.kind != "text" and previous and 0 <= rect.y0 - previous[0] <= 60:
                    elem.context = previous[1][-180:]
                if elem.kind == "text":
                    previous = (rect.y1, elem.content)
                if elem.content and len(samples) < 5:
                    samples.append(elem.content[:1000])
                total_text += len(elem.content)
                if total_text > 5_000_000:
                    raise InvalidPDF("Extracted text exceeds the processing budget.")
                if (elem.kind == "text" and elements and elements[-1].kind == "text"
                        and elements[-1].page_number == number and elements[-1].context == section
                        and not (elem.links or elements[-1].links)
                        and elements[-1].language == elem.language and len(elements[-1].content) < 8000):
                    elements[-1].content += "\n\n" + elem.content
                else:
                    elements.append(elem)

    if not elements:
        raise InvalidPDF("No readable content was found in this PDF.")
    return ParsedPDFResult(number, detect_language_safe("\n".join(samples)), elements, skipped_renders)
