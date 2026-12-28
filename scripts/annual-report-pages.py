"""The pages of a company's annual report that give its foreign earnings, its sales by region, its
largest customers and its research spending, as text with the columns of a page kept apart.

Run: python3 -I scripts/annual-report-pages.py report.pdf pages.json

A report runs to 150-500 pages, often set in two to four columns, and two reports on one sheet. A
plain reading runs the columns together, so a line about sales ends in one about directors. Here
each column is read on its own:
  { "pages": 412, "letters": 1800000, "found": [{ "page": 96, "kinds": ["foreign"], "text": "..." }] }
Read by supabase/functions/_shared/annual-report.ts. Needs PyMuPDF.
"""
import json
import re
import sys

import pymupdf

FIGURE = re.compile(r"\d")
FIGURE_WORD = re.compile(r"^[\u20b9`(-]?\s?\d[\d,]*(?:\.\d+)?\)?$")
KINDS = {
    "foreign": [re.compile(p, re.I) for p in (r"foreign\s+(?:exchange|currency)", r"\bearn|\binflow", r"\bout-?go|\boutflow|\bused\b|\bspent\b|expenditure")],
    # A table row that starts with the home market, on a page about sales by place.
    "regions": [re.compile(p, re.I | re.M) for p in (r"^\W*(?:\(?[a-z\d]{1,3}(?:[.)]\s*|\s+))?(?:(?:revenue|sales?)\s+(?:from|in|within)\s+)?(?:with)?(?:in\s*-?\s*)?(?:india|domestic)\b.{0,24}$|^\W*(?:within\s+)?(?:india|domestic)\s+[\d(]", r"geograph|disaggregat|outside\s+india|rest\s+of\s+(?:the\s+)?world|\bexports?\b|foreign\s+countr", r"revenue|sales|turnover")],
    "customers": [re.compile(p, re.I) for p in (r"customer", r"\b(?:10|ten)\s*(?:%|per\s*cent)", r"revenue|sales")],
    "research": [re.compile(p, re.I) for p in (r"research\s*(?:and|&)\s*development|\bR\s*&\s*D\b", r"expenditure|expenses|spend", r"\bcapital\b", r"revenue|recurring")],
}
# A table can run on to the next page.
RUNS_ON = {"foreign": 1, "research": 1}
MAX_PAGES = {"foreign": 8, "regions": 40, "customers": 14, "research": 6}
# A gap between columns: this wide, somewhere in the middle, and crossed by few of the lines.
GAP = 9
CROSSED = 0.1
MIN_LINES = 8
# A right-hand side that is mostly figures belongs to the labels on its left, and so does one whose
# lines start with a figure next to words this often.
FIGURES = 0.55
ROWS = 3
ROWS_SHARE = 0.2
MAX_SPLITS = 3


def lines_of(words):
    """Words gathered into lines by height on the page, each line left to right."""
    lines = []
    for word in sorted(words, key=lambda w: (w[1] + w[3]) / 2):
        middle, height = (word[1] + word[3]) / 2, word[3] - word[1]
        if lines and middle - lines[-1][0] < height * 0.45:
            lines[-1][1].append(word)
        else:
            lines.append([middle, [word]])
    return [sorted(line, key=lambda w: w[0]) for _, line in lines]


def mostly_figures(words):
    return sum(1 for w in words if FIGURE.search(w[4])) >= FIGURES * len(words)


def cuts_a_table(lines, x):
    """How surely a cut at x would part labels from their figures: 0 no, 1 perhaps, 2 yes."""
    rows = both = 0
    for line in lines:
        left, right = [w for w in line if w[2] <= x], [w for w in line if w[0] >= x]
        both += bool(left and right)
        if left and right and FIGURE_WORD.match(right[0][4]) and any(c.isalpha() for c in "".join(w[4] for w in left)):
            rows += 1
    return 0 if rows < ROWS else 1 if rows < ROWS_SHARE * both else 2


def column_gap(words):
    """Where the page divides in two columns, or None."""
    left, right = min(w[0] for w in words), max(w[2] for w in words)
    lines = lines_of(words)
    if len(lines) < MIN_LINES or right - left < 200:
        return None
    best = None
    for step in range(28, 73, 2):
        x = left + (right - left) * step / 100
        crossed = sum(1 for line in lines if any(w[0] < x + GAP / 2 and w[2] > x - GAP / 2 for w in line))
        if (best is None or crossed < best[0]) and crossed <= CROSSED * len(lines) and cuts_a_table(lines, x) < 2:
            best = (crossed, x)
    if best is None:
        return None
    x = best[1]
    sides = [[w for w in words if w[2] <= x], [w for w in words if w[0] >= x]]
    if any(len(lines_of(side)) < MIN_LINES for side in sides if side) or not all(sides) or mostly_figures(sides[1]):
        return None
    return x


def spaced(line):
    """A line as text, with a wide gap between words kept as three spaces."""
    out = line[0][4]
    for before, word in zip(line, line[1:]):
        out += ("   " if word[0] - before[2] > 1.2 * (word[3] - word[1]) else " ") + word[4]
    return out


def columns_text(words, splits=0):
    if not words:
        return ""
    x = column_gap(words) if splits < MAX_SPLITS else None
    if x is None:
        return "\n".join(spaced(line) for line in lines_of(words))
    # A heading across the page goes with the side it starts on.
    sides = [[w for w in words if (w[0] + w[2]) / 2 < x], [w for w in words if (w[0] + w[2]) / 2 >= x]]
    return "\n".join(columns_text(side, splits + 1) for side in sides)


def page_text(words):
    """The page with its columns read apart. Where a cut may have split a table, the page as it stands follows."""
    text = columns_text(words)
    x = column_gap(words) if words else None
    lines = lines_of(words) if x is not None else []
    return text + "\n\n" + "\n".join(spaced(line) for line in lines) if x is not None and cuts_a_table(lines, x) else text


def main(source, target):
    doc = pymupdf.open(source)
    plain = [page.get_text() for page in doc]
    wanted = {}
    for kind, patterns in KINDS.items():
        pages = [i for i, text in enumerate(plain) if all(p.search(text) for p in patterns)][: MAX_PAGES[kind]]
        for index in pages:
            for page in range(index, min(index + RUNS_ON.get(kind, 0), len(doc) - 1) + 1):
                wanted.setdefault(page, set()).add(kind)
    found = [{"page": page + 1, "kinds": sorted(kinds), "text": page_text(doc[page].get_text("words"))} for page, kinds in sorted(wanted.items())]
    with open(target, "w", encoding="utf-8") as out:
        json.dump({"pages": len(doc), "letters": sum(len(t) for t in plain), "found": found}, out, ensure_ascii=False)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
