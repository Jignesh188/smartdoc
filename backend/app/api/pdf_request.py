"""Transport validation for the single binary PDF request."""
import asyncio
import re

from fastapi import HTTPException, Request
from starlette.requests import ClientDisconnect

from app.services.pdf_storage import MAX_PDF_SIZE_BYTES


async def read_pdf(request: Request, filename: str) -> bytes:
    if request.headers.get("content-type", "").partition(";")[0].strip().lower() != "application/pdf":
        raise HTTPException(415, "Choose a PDF file.")
    if (
        filename != filename.strip()
        or not re.fullmatch(r"[^/\\\x00-\x1f\x7f]*[^\s./\\\x00-\x1f\x7f][^/\\\x00-\x1f\x7f]*\.pdf", filename, re.I)
    ):
        raise HTTPException(400, "Invalid PDF filename.")
    size_error = "Please upload a PDF smaller than or equal to 4.5 MB."
    length = request.headers.get("content-length")
    if length and (not length.isdecimal() or len(length) > 12):
        raise HTTPException(400, "Invalid PDF size.")
    if length and int(length) > MAX_PDF_SIZE_BYTES:
        raise HTTPException(413, size_error)
    data = bytearray()
    try:
        async with asyncio.timeout(15):
            async for part in request.stream():
                if len(data) + len(part) > MAX_PDF_SIZE_BYTES:
                    raise HTTPException(413, size_error)
                data.extend(part)
    except (TimeoutError, ClientDisconnect):
        raise HTTPException(408, "PDF upload interrupted.") from None
    if not data:
        raise HTTPException(400, "This PDF is empty.")
    if (length and int(length) != len(data)) or not data[:1024].lstrip().startswith(b"%PDF-") or b"%%EOF" not in data[-4096:]:
        raise HTTPException(400, "The PDF is incomplete or damaged.")
    return bytes(data)
