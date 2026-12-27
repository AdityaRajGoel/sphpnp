"""Tables from the pages of an IPO prospectus that list its directors or its legal cases.

Run: python3 -I scripts/prospectus-tables.py prospectus.pdf tables.json

A prospectus runs to 400-900 pages, so the pages are found by their words first and only
those are searched for ruled tables. Each cell keeps its left and right edge, because a
heading and the figures under it can fall in different columns of the same grid:
  [{ "page": 62, "rows": [[[left, right, "text"], ...], ...] }, ...]
Read by supabase/functions/_shared/prospectus-cells.ts. Needs PyMuPDF.
"""
import json
import re
import sys

import pymupdf

COVER_PAGES = 4
BOARD = [re.compile(p, re.I) for p in (r"\bDIN\b|director identification", r"\bname\b", r"designation|\baddress\b")]
CASES = [re.compile(p, re.I) for p in (r"criminal", r"\btax", r"aggregate|amount", r"(?:against|by)\s+(?:our|the)?\s*company|name of entity|particulars")]
NUMBER = re.compile(r"(?<!\d)\d{8}(?!\d)")
SUMMARY = re.compile(r"\bNil\b|\bN\.?A\.?\b|(?:^|\n)\s*[-\u2013]\s*(?:\n|$)", re.I)
# How many matching pages to read, and how many after each: tables run on.
LIMITS = {"board": (3, 3), "cases": (4, 2)}


def is_board(text):
    return len(NUMBER.findall(text)) >= 2 and all(p.search(text) for p in BOARD)


def is_cases(text):
    return len(SUMMARY.findall(text)) >= 4 and all(p.search(text) for p in CASES)


def pages_wanted(doc):
    found = {"board": [], "cases": []}
    for index in range(COVER_PAGES, len(doc)):
        if all(len(found[kind]) >= LIMITS[kind][0] for kind in found):
            break
        text = doc[index].get_text()
        for kind, matches in (("board", is_board), ("cases", is_cases)):
            if len(found[kind]) < LIMITS[kind][0] and matches(text):
                found[kind].append(index)
    return sorted({page + n for kind, pages in found.items() for page in pages for n in range(LIMITS[kind][1] + 1) if page + n < len(doc)})


def text_in(words, box):
    """The words centred in a box, line by line. Whole words: a letter can stick out over the ruled line."""
    left, top, right, bottom = box
    inside = sorted((w for w in words if left <= (w[0] + w[2]) / 2 < right and top <= (w[1] + w[3]) / 2 < bottom), key=lambda w: w[1] + w[3])
    lines = []
    for word in inside:
        middle, height = (word[1] + word[3]) / 2, word[3] - word[1]
        if lines and middle - lines[-1][0] < height / 2:
            lines[-1][1].append(word)
        else:
            lines.append((middle, [word]))
    return "\n".join(" ".join(w[4] for w in sorted(line, key=lambda w: w[0])) for _, line in lines)


def whole_cell(box, row_end, boxes):
    """A cell down to the next one below it. Shading behind a line of text is taken for a cell that ends with that line."""
    left, _, right, bottom = box
    below = [b[1] for b in boxes if b[1] >= bottom - 1 and min(right, b[2]) - max(left, b[0]) > 1]
    return (*box[:3], max(bottom, min([row_end, *below])))


def cells_of(table, words):
    boxes = [box for row in table.rows for box in row.cells if box]
    rows = []
    for row in table.rows:
        cells = [[round(box[0]), round(box[2]), text_in(words, whole_cell(box, row.bbox[3], boxes))] for box in row.cells if box]
        cells = [cell for cell in cells if cell[2]]
        if cells:
            rows.append(cells)
    return rows


def tables_on(page):
    words = page.get_text("words")
    return [rows for rows in (cells_of(table, words) for table in page.find_tables().tables) if rows]


def main(source, target):
    doc = pymupdf.open(source)
    tables = [{"page": page + 1, "rows": rows} for page in pages_wanted(doc) for rows in tables_on(doc[page])]
    with open(target, "w", encoding="utf-8") as out:
        json.dump(tables, out, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
