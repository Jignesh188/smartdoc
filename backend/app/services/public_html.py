"""Bounded, static HTML recovery when the hosted reader cannot connect."""
import asyncio
import ipaddress
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

import httpx

from app.services.url_detector import InvalidLinkError, _check_dns_public, normalize_url

MAX_BYTES = 2_000_000


class _PageText(HTMLParser):
    """Read visible text and link labels without executing or fetching subresources."""

    def __init__(self, url):
        super().__init__()
        self.url = url
        self.skip = None
        self.in_title = False
        self.title = []
        self.lines = []
        self.words = []
        self.links = {}
        self.href = None
        self.visible = 0

    def flush(self):
        line = " ".join(self.words)
        if line.strip():
            self.lines.append(line.strip())
        self.words.clear()

    def handle_starttag(self, tag, attrs):
        if self.skip:
            return
        if tag in {"script", "style", "noscript", "template", "svg", "iframe"}:
            self.skip = tag
        elif tag == "title":
            self.in_title = True
        elif tag in {"p", "div", "br", "li", "tr", "section", "article", "header", "footer"}:
            self.flush()
        elif tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            self.flush()
            self.words.append("#" * int(tag[1]))
        elif tag == "a":
            self.href = None
            href = (dict(attrs).get("href") or "").strip()
            if href and not href.startswith("#") and len(href) <= 2048 and len(self.links) < 200:
                try:
                    link = urljoin(self.url, href)
                    parts = urlsplit(link)
                    if (parts.scheme in {"http", "https"} and parts.hostname and parts.username is None
                            and len(link) <= 2048 and not any(c.isspace() for c in link)):
                        self.links[link] = None
                        self.href = link
                except ValueError:
                    pass

    def handle_endtag(self, tag):
        if self.skip:
            if tag == self.skip:
                self.skip = None
            return
        if tag == "title":
            self.in_title = False
        elif tag == "a" and self.href:
            self.words.append(self.href)
            self.href = None
        elif tag in {"h1", "h2", "h3", "h4", "h5", "h6", "li", "p", "tr", "div"}:
            self.flush()

    def handle_data(self, data):
        if self.skip:
            return
        text = " ".join(data.split())
        if self.in_title:
            self.title.append(text)
        elif text:
            self.visible += len(text)
            self.words.append(text)


def _extract(url, html):
    parser = _PageText(url)
    parser.feed(html)
    parser.close()
    parser.flush()
    title = " ".join(parser.title)
    if parser.visible < 100 or title.casefold().strip(" .!") in {
        "access denied", "just a moment", "verify you are human", "request blocked", "403 forbidden",
    }:
        return None
    return {"metadata": {"title": title}, "markdown": "\n".join(parser.lines),
            "links": list(parser.links)}


async def read_public_html(url: str) -> dict | None:
    target = httpx.URL(normalize_url(url))
    if target.scheme != "https" or target.port not in (None, 443):
        return None
    host = target.raw_host.decode("ascii")
    async with asyncio.timeout(14):
        try:
            addresses = await asyncio.to_thread(_check_dns_public, host)
        except InvalidLinkError:
            return None
        # Pin the validated address at connect time. Keep the original hostname
        # for TLS verification and virtual hosting. Never follow redirects.
        async with httpx.AsyncClient(trust_env=False, follow_redirects=False,
                                     timeout=httpx.Timeout(6, connect=3)) as client:
            for address in addresses[:3]:
                ip = ipaddress.ip_address(address)
                if ip.is_multicast or ip.is_reserved or ip.is_link_local or not ip.is_global:
                    continue
                try:
                    async with client.stream(
                        "GET", target.copy_with(host=address),
                        headers={"Host": target.netloc.decode("ascii"), "Accept": "text/html",
                                 "Accept-Encoding": "identity"},
                        extensions={"sni_hostname": host},
                    ) as response:
                        mime = response.headers.get("content-type", "").split(";")[0].strip().lower()
                        if (response.status_code != 200 or mime != "text/html"
                                or response.headers.get("content-encoding", "identity").lower() != "identity"):
                            return None
                        body = bytearray()
                        partial = False
                        async for block in response.aiter_raw():
                            remaining = MAX_BYTES - len(body)
                            if len(block) > remaining:
                                body.extend(block[:remaining])
                                partial = True
                                break
                            body.extend(block)
                        html = body.decode(response.encoding or "utf-8", errors="replace")
                        data = await asyncio.to_thread(_extract, url, html)
                        if data and partial:
                            data["partial_html"] = True
                        return data
                except httpx.TransportError:
                    continue
    return None
