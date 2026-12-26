"""Dynamic URL extraction, normalization, and SSRF validation for chat links."""
from __future__ import annotations

import asyncio
import ipaddress
import re
import socket
from urllib.parse import urlsplit, urlunsplit

MAX_URL_LENGTH = 2048

_URL_PATTERN = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)
_TRAILING_PUNCT = ".,;:!?)]}>\"'"
_BLOCKED_HOSTNAMES = frozenset({"localhost", "localhost.localdomain"})
_BLOCKED_SUFFIXES = (".local", ".localhost", ".internal", ".home.arpa")


class InvalidLinkError(ValueError):
    """Raised when a URL fails syntax or SSRF safety validation."""


def _strip_wrapping_punct(raw: str) -> str:
    url = raw.strip()
    while url and url[-1] in _TRAILING_PUNCT:
        if url[-1] == ")" and url.count("(") >= url.count(")"):
            break
        url = url[:-1]
    return url


def normalize_url(raw_url: str) -> str:
    """Validate syntax and return a canonical http(s) URL without fragments."""
    url = _strip_wrapping_punct(raw_url)
    if not url or len(url) > MAX_URL_LENGTH:
        raise InvalidLinkError("Please provide a valid URL (up to 2,048 characters).")

    try:
        parts = urlsplit(url)
    except ValueError as exc:
        raise InvalidLinkError("That link format looks invalid.") from exc

    scheme = parts.scheme.lower()
    if scheme not in {"http", "https"}:
        raise InvalidLinkError("Only HTTP and HTTPS links are supported.")
    if parts.username is not None or parts.password is not None:
        raise InvalidLinkError("Links containing embedded credentials are not allowed.")
    if not parts.hostname:
        raise InvalidLinkError("That link is missing a valid hostname.")

    host = parts.hostname.rstrip(".").lower()
    if host in _BLOCKED_HOSTNAMES or any(host.endswith(suffix) for suffix in _BLOCKED_SUFFIXES):
        raise InvalidLinkError("Private or local network links cannot be scraped.")

    try:
        port = parts.port
    except ValueError as exc:
        raise InvalidLinkError("That link contains an invalid port number.") from exc

    # Rebuild netloc stripping default ports and lowercasing host.
    bracketed_host = f"[{host}]" if ":" in host else host
    if port is None or (scheme == "http" and port == 80) or (scheme == "https" and port == 443):
        netloc = bracketed_host
    else:
        netloc = f"{bracketed_host}:{port}"

    path = parts.path or "/"
    return urlunsplit((scheme, netloc, path, parts.query, ""))


def _is_public_ip(ip_text: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip_text)
    except ValueError:
        return False
    return bool(addr.is_global)


def _check_dns_public(hostname: str) -> None:
    try:
        addr = ipaddress.ip_address(hostname)
    except ValueError:
        addr = None

    if addr is not None:
        if not addr.is_global:
            raise InvalidLinkError("Private or internal IP addresses cannot be scraped.")
        return

    try:
        infos = socket.getaddrinfo(hostname, None, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise InvalidLinkError("Could not resolve that website's domain name.") from exc

    if not infos:
        raise InvalidLinkError("Could not resolve that website's domain name.")

    for info in infos:
        ip_text = info[4][0]
        if not _is_public_ip(ip_text):
            raise InvalidLinkError("Private or internal network addresses cannot be scraped.")


async def validate_public_url(raw_url: str) -> str:
    """Normalize a URL and ensure it resolves exclusively to public IPs (SSRF guard)."""
    normalized = normalize_url(raw_url)
    host = (urlsplit(normalized).hostname or "").rstrip(".").lower()
    await asyncio.to_thread(_check_dns_public, host)
    return normalized


def extract_url_and_question(text: str) -> tuple[str | None, str, int]:
    """
    Extract the first http(s) URL from a chat message and separate the question.

    Returns:
        (raw_first_url_or_none, remaining_question_text, total_urls_found)
    """
    matches = list(_URL_PATTERN.finditer(text or ""))
    if not matches:
        return None, (text or "").strip(), 0

    first_match = matches[0]
    first_url = _strip_wrapping_punct(first_match.group(0))

    # Remove the matched URL from the message while keeping surrounding question text.
    before = text[: first_match.start()]
    after = text[first_match.start() + len(first_url) :]
    remainder = f"{before} {after}"
    # Clean stray leading/trailing punctuation left after URL removal (e.g. ", what is this?").
    remainder = re.sub(r"\s+", " ", remainder).strip()
    remainder = re.sub(r"^[,;:\-–—]+\s*", "", remainder).strip()
    remainder = re.sub(r"\s*[,;:\-–—]+$", "", remainder).strip()

    return first_url, remainder, len(matches)
