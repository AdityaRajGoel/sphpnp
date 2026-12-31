"""The tables of largest customers and suppliers in a prospectus, read by MinerU: a second reader for pages
whose tables prospectus-tables.py could not take apart (no ruled lines, headings over several columns).

MinerU (https://github.com/opendatalab/MinerU) looks at a picture of the page with models of 1.6 GB: 7 to 9
seconds a document on a GitHub machine, now and then a minute and a half. ipo-prospectus.mts calls it only when
MINERU_PYTHON names an interpreter that has it. Everything runs on this machine.

A model can misread a digit. A table is kept only when every figure in it also stands in the page's own text,
and _shared/prospectus-trade.ts then checks that the shares follow from the amounts.

Run: python -I prospectus-mineru.py document.pdf tables.json
"""

import importlib.util
import json
import re
import sys
import tempfile
from html.parser import HTMLParser
from pathlib import Path

import pymupdf

KINDS = ("customers", "suppliers")
TIER = "standard"
MOST_PAGES = 4
ABOVE = 900
COLUMN = 50


def page_finder():
    """prospectus-tables.py, whose name Python cannot import."""
    spec = importlib.util.spec_from_file_location("prospectus_tables", Path(__file__).with_name("prospectus-tables.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class Grid(HTMLParser):
    """A table's HTML as rows of [left, right, text]: column n runs from 50n to 50n + 48, as if measured on the page."""

    def __init__(self):
        super().__init__()
        self.rows, self.busy, self.column, self.cell = [], {}, 0, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.rows.append([])
            self.column = 0
        elif tag in ("td", "th"):
            row, spans = len(self.rows) - 1, dict(attrs)
            while (row, self.column) in self.busy:
                self.column += 1
            wide, tall = int(spans.get("colspan") or 1), int(spans.get("rowspan") or 1)
            self.busy.update({(row + down, self.column + across): True for down in range(tall) for across in range(wide)})
            self.cell = [self.column * COLUMN, (self.column + wide) * COLUMN - 2, ""]
            self.column += wide

    def handle_data(self, data):
        if self.cell is not None:
            self.cell[2] += f"{data} "

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.cell[2] = " ".join(self.cell[2].split())
            if self.cell[2]:
                self.rows[-1].append(self.cell)
            self.cell = None


def rows_of(html):
    grid = Grid()
    grid.feed(html)
    return [row for row in grid.rows if row]


def words_of(content):
    if isinstance(content, str):
        return re.sub(r"<[^>]+>", " ", content)
    if isinstance(content, list):
        return " ".join(words_of(part) for part in content)
    return words_of(content.get("content", "")) if isinstance(content, dict) else ""


def tables_in(blocks):
    """Each table with the text over it."""
    above = ""
    for block in blocks:
        parts = block["content"] if isinstance(block.get("content"), list) else [block]
        if block["type"] != "table":
            above = f"{above}\n{words_of(block.get('content', ''))}"
            continue
        above += "".join(f"\n{words_of(part)}" for part in parts if "caption" in part["type"])
        for part in parts:
            if isinstance(part.get("content"), str) and "<table" in part["content"]:
                yield above[-ABOVE:], rows_of(part["content"])
        above = ""


def stands_on(rows, text):
    """Whether every figure of the table is in the page's text."""
    printed = set(re.findall(r"\d+(?:\.\d+)?", text.replace(",", "")))
    return all(figure in printed for row in rows for cell in row for figure in re.findall(r"\d+(?:\.\d+)?", cell[2].replace(",", "")))


def blocks_of(doc, pages):
    """What MinerU sees on each of these pages (counted from 0)."""
    if not pages:
        return []
    from mineru import parse

    with tempfile.TemporaryDirectory() as folder:
        cut = pymupdf.open()
        for page in pages:
            cut.insert_pdf(doc, from_page=page, to_page=page)
        path = str(Path(folder) / "pages.pdf")
        cut.save(path)
        read = json.loads(parse(path, tier=TIER).to_json())["pages"]
    return [(page, p["blocks"]) for page, p in zip(pages, read, strict=True)]


def main(source, target):
    finder, doc = page_finder(), pymupdf.open(source)
    found = finder.pages_found(doc)
    wanted = {kind: finder.pages_wanted(doc, found, (kind,))[:MOST_PAGES] for kind in KINDS}
    pages = sorted({page for some in wanted.values() for page in some})
    tables = []
    for page, blocks in blocks_of(doc, pages):
        text = doc[page].get_text()
        good = [(above, rows) for above, rows in tables_in(blocks) if rows and stands_on(rows, text)]
        tables += [{"page": page + 1, "kind": kind, "above": above, "rows": rows} for kind in KINDS if page in wanted[kind] for above, rows in good]
    Path(target).write_text(json.dumps(tables, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
