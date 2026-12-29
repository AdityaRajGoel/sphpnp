"""Tables from the pages of an IPO prospectus that list its directors, its legal cases, what the
money is for and what the issue costs, the listed companies it compares itself with, how much of
its sales and purchases come from its largest customers and suppliers, or who works for it.

Run: python3 -I scripts/prospectus-tables.py prospectus.pdf tables.json

A prospectus runs to 400-900 pages, so the pages are found by their words first and only
those are searched for ruled tables. Each cell keeps its left and right edge, because a
heading and the figures under it can fall in different columns of the same grid:
  [{ "page": 62, "rows": [[[left, right, "text"], ...], ...] }, ...]
The money, peer, trade and staff tables also carry their "kind" and "above", the text just over them: the unit is
often printed there. Read by prospectus-cells.ts, prospectus-money.ts, prospectus-peers.ts,
prospectus-trade.ts and prospectus-staff.ts in supabase/functions/_shared.
Needs PyMuPDF.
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
AMOUNT = r"(?:\d{1,3}(?:,\d{2,3})+|\d+\.\d\d)"
FIGURE = re.compile(AMOUNT)
# The purpose nearly every issue lists last, with its amount beside it.
USES = re.compile(r"general\s+corporate\s+purposes?[^\d\u25cf]{0,30}(?:\(\d\)[^\d\u25cf]{0,12})*(?:\u20b9|Rs\.?)?\s*\d[\d,]*", re.I)
COSTS = [re.compile(p, re.I) for p in (r"registrar", r"commission|brokerage", r"\btotal\b", r"printing|advertis|underwrit")]
PEERS = [re.compile(p, re.I) for p in (r"\bpeers?\b", r"P\s*/\s*E|price\s*(?:to|/)\s*earning", r"\bNAV\b|net\s+asset\s+value|book\s+value", r"RoNW|return\s+on\s+net\s*worth", r"\bEPS\b|earnings?\s+per")]
COUNT = r"(?:one|three|five|ten|twenty|1|3|5|10|20)"
TOP = r"(?:\btop\s+(?:\(?\d+\)?\s+)?%s\b[^.\d%%]{0,25}|\blargest\s+)(?:%s)"
CUSTOMERS = re.compile(TOP % (COUNT, "customers?|clients?"), re.I)
SUPPLIERS = re.compile(TOP % (COUNT, "suppliers?|vendors?"), re.I)
SHARE = re.compile(r"\b\d{1,3}\.\d{1,2}\b")
STAFF_HEAD = re.compile(
    r"(?:number|nos?\.?|total|count|strength)\s+of\s+(?:our\s+)?(?:permanent\s+|full[- ]time\s+|on[- ]roll\s+)*"
    r"(?:employees|personnel|persons|people|staff|workers|manpower)|manpower|head\s?count|employee\s+strength", re.I)
# A department with a count beside it or on the next line.
DEPARTMENT = re.compile(
    r"\b(?:accounts?|finance|sales|production|marketing|admin\w*|human resources?|hr|operations?|management|purchase|procurement"
    r"|quality|stores?|engineering|design|legal|maintenance|logistics|technical|information technology|it)\b"
    r"[^\d\n]{0,60}\n?[^\d\n]{0,20}\n?\s*\d{1,3}(?:,\d{3})?\s*(?:\n|$)", re.I)
STAFF_TOTAL = re.compile(r"\btotal\b[^\d%]{0,30}\d[\d,]*\s*(?:\n|$)", re.I)
# How many matching pages to read, and how many after each: tables run on.
LIMITS = {"board": (3, 3), "cases": (4, 2), "uses": (4, 1), "costs": (4, 1), "peers": (5, 1),
          "customers": (4, 0), "suppliers": (4, 0), "staff": (4, 1)}
FACTS = ("board", "cases")
CAPTIONED = {"money": ("uses", "costs"), "peers": ("peers",), "customers": ("customers",), "suppliers": ("suppliers",), "staff": ("staff",)}
CAPTION_HEIGHT = 60


def is_board(text):
    return len(NUMBER.findall(text)) >= 2 and all(p.search(text) for p in BOARD)


def is_cases(text):
    return len(SUMMARY.findall(text)) >= 4 and all(p.search(text) for p in CASES)


def is_uses(text):
    return bool(USES.search(text)) and len(FIGURE.findall(text)) >= 2


def is_costs(text):
    return len(FIGURE.findall(text)) >= 4 and all(p.search(text) for p in COSTS)


def is_peers(text):
    return all(p.search(text) for p in PEERS)


def is_customers(text):
    return len(CUSTOMERS.findall(text)) >= 2 and len(SHARE.findall(text)) >= 4


def is_suppliers(text):
    return len(SUPPLIERS.findall(text)) >= 2 and len(SHARE.findall(text)) >= 4


def is_staff(text):
    return bool(STAFF_HEAD.search(text)) and bool(STAFF_TOTAL.search(text)) and len(DEPARTMENT.findall(text)) >= 3


MATCHES = {"board": is_board, "cases": is_cases, "uses": is_uses, "costs": is_costs, "peers": is_peers,
           "customers": is_customers, "suppliers": is_suppliers, "staff": is_staff}


def pages_found(doc):
    found = {kind: [] for kind in MATCHES}
    for index in range(COVER_PAGES, len(doc)):
        open_kinds = [kind for kind in found if len(found[kind]) < LIMITS[kind][0]]
        if not open_kinds:
            break
        text = doc[index].get_text()
        for kind in open_kinds:
            if MATCHES[kind](text):
                found[kind].append(index)
    return found


def pages_wanted(doc, found, kinds):
    return sorted({page + n for kind in kinds for page in found[kind] for n in range(LIMITS[kind][1] + 1) if page + n < len(doc)})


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


def captioned_tables_on(page, kind):
    words = page.get_text("words")
    for table in page.find_tables().tables:
        rows, top = cells_of(table, words), table.bbox[1]
        if rows:
            yield {"kind": kind, "above": text_in(words, (0, top - CAPTION_HEIGHT, page.rect.width, top)), "rows": rows}


def main(source, target):
    doc = pymupdf.open(source)
    found = pages_found(doc)
    tables = [{"page": page + 1, "rows": rows} for page in pages_wanted(doc, found, FACTS) for rows in tables_on(doc[page])]
    tables += [{"page": page + 1, **table} for kind, wanted in CAPTIONED.items() for page in pages_wanted(doc, found, wanted) for table in captioned_tables_on(doc[page], kind)]
    with open(target, "w", encoding="utf-8") as out:
        json.dump(tables, out, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
