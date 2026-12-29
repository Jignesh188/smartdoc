"""Reconstruct independent grids inside PDF forms using their physical cells."""
from bisect import bisect_right
from collections import Counter
import re

import pymupdf as fitz


def _escape(value):
    # Treat PDF values as literal data, even when they contain Markdown syntax.
    return re.sub(r"([\\|\x60*_\[\]~<>])", r"\\\1", " ".join(value.split()))


def markdown(rows):
    columns = [i for i in range(len(rows[0])) if any(r[i] for r in rows)]
    if len(columns) < 2 or len(rows) < 2:
        return ""
    lines = ["| " + " | ".join(_escape(row[i]) for i in columns) + " |" for row in rows]
    lines.insert(1, "| " + " | ".join(["---"] * len(columns)) + " |")
    return "\n".join(lines)


def _bands(table, rows):
    # None represents a span, whereas a real but empty cell still defines a column.
    # Keep the column boundary of a vertical span without copying its value.
    active = {}
    bands = []
    for physical, values in zip(table.rows, rows):
        y = physical.bbox[1]
        active = {i: bottom for i, bottom in active.items() if bottom > y + 0.5}
        starts = set()
        for i, cell in enumerate(physical.cells):
            if cell is not None:
                active[i] = cell[3]
                starts.add(i)
        for i, value in enumerate(values):
            if value and i not in active:
                active[i] = physical.bbox[3]
                starts.add(i)
        if active and any(values):
            bands.append((tuple(sorted(active)), starts, values, y, min(active.values())))
    return bands


def _sections(table, rows):
    bands = _bands(table, rows)
    pos = 0
    while pos < len(bands):
        start = pos
        cols, _, first, top, _ = bands[pos]
        headers = {i: first[i] for i in cols}
        # A split into finer columns immediately below a parent heading.
        # Each child inherits only the heading directly over its own span.
        while pos + 1 < len(bands):
            finer, new, labels, _, _ = bands[pos + 1]
            if finer[0] != cols[0] or not set(cols) < set(finer) or not any(labels[i] for i in new):
                break
            if any(re.match(r"^[^\w]*\d", labels[i]) for i in new):
                break
            if not (len(cols) == 1 or len(new) < len(finer) or
                    (pos + 2 < len(bands) and bands[pos + 2][0] == finer)):
                break
            headers = {
                i: " / ".join(dict.fromkeys(filter(None, (
                    headers[cols[bisect_right(cols, i) - 1]], labels[i]
                )))) for i in finer
            }
            cols = finer
            pos += 1
        header_end = pos
        pos += 1
        while pos < len(bands) and bands[pos][0] == cols:
            pos += 1
        # Keep a merged footer in the grid when its remaining boundaries align.
        while pos > header_end + 1 and pos < len(bands) and len(bands[pos][0]) >= 2 and set(bands[pos][0]) < set(cols):
            pos += 1
        values = [[headers[i] for i in cols]]
        values.extend([row[i] for i in cols] for _, _, row, _, _ in bands[header_end + 1:pos])
        external = start == 0 and table.header.external and len(table.header.names) == len(first)
        if external and any(table.header.names):
            values.insert(0, [(table.header.names[i] or "").strip() for i in cols])
        spans = any(len(new) < len(layout) for layout, new, *_ in bands[start:pos])
        # In a form, a single cell often holds both its label and its value.
        # Such cells must not become headers for unrelated fields underneath.
        form = (not external and start == header_end and spans and
                any("\n" in cell for row in values for cell in row))
        if not form and all(not v or re.match(r"^[^\w]*\d", v) for v in values[0]):
            values.insert(0, [f"Column {i+1}" for i in range(len(cols))])
        md = "" if form else markdown(values)
        rect = fitz.Rect(table.bbox[0], top, table.bbox[2], bands[pos - 1][4])
        if md:
            yield rect, "table", md
        else:
            # Column order keeps a label above its address together across rows.
            fields = ["\n".join(cell for cell in column if cell) for column in zip(*values)]
            yield rect, "text", "\n\n".join(filter(None, fields))


def aligned_columns(blocks):
    """Only try borderless detection when several text rows line up."""
    rows = {}
    for block in blocks:
        for line in block.get("lines", []):
            x, y = line["bbox"][:2]
            rows.setdefault(round(y / 4), set()).add(round(x / 6))
    counts = Counter(x for xs in rows.values() if len(xs) >= 3 for x in xs)
    return sum(count >= 3 for count in counts.values()) >= 3


def page_tables(page):
    accepted = []
    for table in sorted(page.find_tables().tables, key=lambda t: -fitz.Rect(t.bbox).get_area()):
        rect = fitz.Rect(table.bbox)
        rows = [[(v or "").strip() for v in row] for row in table.extract()]
        if len(rows) < 2 or not any(any(row) for row in rows):
            continue
        # Some PDFs produce a second, nested detection of the same printed text.
        tokens = Counter(re.findall(r"\S+", " ".join(cell for row in rows for cell in row)))
        if any((rect & other).get_area() >= 0.98 * rect.get_area() and tokens <= seen
               for other, seen in accepted):
            continue
        parts = list(_sections(table, rows))
        if parts and any(part[2] for part in parts):
            accepted.append((rect, tokens))
            yield rect, parts


def _cells(line):
    # The serializer escapes literal pipes inside cells.
    return line[2:-2].split(" | ")


def _field_rows(labels, row, limit):
    for i, (key, value) in enumerate(zip(labels, _cells(row)), 1):
        key = key or f"Column {i}"
        # Preserve even exceptionally long labels as data under a stable column ID.
        pairs = []
        if len(key) > limit // 2:
            pairs.append((f"Column {i} heading", key))
            key = f"Column {i}"
        pairs.append((key, value))
        for label, remaining in pairs:
            while True:
                end = limit - len(label) - 7
                if len(remaining) > end and remaining[end - 1] == "\\":
                    end -= 1
                yield f"| {label} | {remaining[:end]} |"
                remaining = remaining[end:]
                if not remaining:
                    break


def table_chunks(content, limit):
    """Repeat headers at row boundaries. Pivot oversized rows instead of slicing Markdown."""
    lines = content.splitlines()
    if len(lines) < 3:
        yield content
        return
    header = "\n".join(lines[:2])
    piece = header
    for index, row in enumerate(lines[2:], 1):
        if len(piece) + 1 + len(row) > limit and piece != header:
            yield piece
            piece = header
        if len(header) + 1 + len(row) <= limit:
            piece += "\n" + row
            continue
        narrow = f"| Field | Row {index} |\n| --- | --- |"
        part = narrow
        for field in _field_rows(_cells(lines[0]), row, limit - len(narrow) - 1):
            if len(part) + 1 + len(field) > limit:
                yield part
                part = narrow
            part += "\n" + field
        yield part
    if piece != header:
        yield piece


def table_search_text(piece):
    """Pair fields with values for search while retaining the grid as evidence."""
    lines = piece.splitlines()
    labels = _cells(lines[0])
    rows = ["; ".join(f"{key}: {v}" for key, v in zip(labels, _cells(row)) if v)
            for row in lines[2:]]
    text = "\n".join(rows)
    # Avoid multiplying long headers across many short numeric rows.
    return text if text and len(text) <= 2 * len(piece) else piece
