/**
 * What a company's annual report says about its business abroad and its largest customers:
 *
 *  - foreign exchange earned and spent, which every board's report must state (Companies (Accounts)
 *    Rules 2014, rule 8(3)(C)): the nearest thing to exports and imports a company files;
 *  - sales by region, from the notes to the accounts;
 *  - whether any one customer brings a tenth of sales or more (Ind AS 108, paragraph 34);
 *  - money spent on research, also from the board's report.
 *
 * Reports are laid out in every way there is, so nothing is taken on one reading alone. Foreign
 * exchange must read the same in two different readings of the page. Regions and research must add up
 * to the total printed under them, in both years, and regions must also come near the sales we hold.
 * Pure; the pages come from scripts/annual-report-pages.py and pdftotext.
 */

/** This year and the year before, in rupees. */
export type Years = [now: number, before: number | null];
export type Foreign = { earned: Years | null; spent: Years | null };
export type Region = { name: string; now: number; before: number | null };
export type Regions = { rows: Region[]; total: Years };
/** `said` is the company's sentence, or null when it gives an amount without its unit. */
export type LargeCustomers = { count: number; said: string | null };

const UNITS: [RegExp, number][] = [
  [/^(?:crores?|crs?\.?)$/i, 1e7],
  [/^(?:lakhs?|lacs?|lakh?s?\.)$/i, 1e5],
  [/^(?:millions?|mn|mio)$/i, 1e6],
  [/^(?:billions?|bn)$/i, 1e9],
  [/^(?:thousands?|'?000s?)$/i, 1e3],
  // "₹ 4,25,02,731/-": written out in full.
  [/^\/-$/, 1],
];
const UNIT_WORD = String.raw`(crores?|crs?\b\.?|lakhs?|lacs?|millions?|mn\b|mio\b|billions?|bn\b|thousands?|'?000s?\b|\/-)`;
/** A rupee sign, or one of the letters its font turns into when the text is taken out. */
const RUPEE = String.raw`(?:₹|\`|Rs\.?|INR|\b[HCDJv](?=\s?\d))`;
const FIGURE = String.raw`\(?-?\d[\d,]*(?:\.\d+)?\)?`;
const NIL = String.raw`\bnil\b|\bnone\b|[-–—](?=\s*$|\s{2,})`;

const scaleOf = (word: string): number | null => UNITS.find(([re]) => re.test(word.trim()))?.[1] ?? null;
const number = (text: string): number => {
  const n = Number(text.replace(/[(),\s-]/g, ""));
  return /^\s*[(-]/.test(text) ? -n : n;
};
const rupees = (text: string, scale: number): number => Math.round(number(text) * scale);

/** "Rs. 3852.18/- Lakhs" is in lakhs: the sign says rupees only when no unit follows it. */
const plainSigns = (text: string): string => text.replace(new RegExp(String.raw`\/-(?=\s*(?:crore|lakh|lac|million|billion|thousand))`, "gi"), "");
/** The least an amount written out in rupees can be: under this, "12.50/-" stands in a table of lakhs. */
const WRITTEN_OUT = 100_000;
const tooSmall = (unit: string, figure: string): boolean => unit === "/-" && Math.abs(number(figure)) < WRITTEN_OUT;

/** The years named in a line, as the year each ends in: "FY 2025-26" and "March 31, 2026" are both 2026. A figure such as 2,080.87 is no year. */
function yearsIn(line: string): number[] {
  return [...line.matchAll(/(?<![\d,])(20[0-4]\d)(?![.,]\d)(?:\s*[-–/]\s*(?:20)?(\d\d))?\b|\bFY\s?'?(\d\d)\b(?!\s*[-–/]?\d)/gi)].map((m) => (m[3] ? 2000 + Number(m[3]) : m[2] ? 2000 + Number(m[2]) : Number(m[1])));
}

/** Whether the lines above a table put the older year first; null when they do not name two years. */
function olderFirst(above: readonly string[]): boolean | null {
  for (let i = above.length - 1; i >= 0; i--) {
    // "March 31," on one line and "2026   2025" on the next: the pair of years is what counts.
    const years = yearsIn(above[i]);
    if (years.length >= 2 && years[0] !== years[1]) return years[0] < years[1];
  }
  return null;
}

const FOREIGN = /foreign\s+(?:exchange|currency)/i;
const EARNED = /\b(?:earn(?:ed|ings?)|in-?flows?|receipts?)\b/i;
const SPENT = /\b(?:out-?go(?:ings?)?|out-?flows?|used|spent|expenditure|utili[sz]ed|payments?)\b/i;
/** How far under the heading its figures may be, and how far up a unit or a year is looked for. */
const REACH = 26;
const LOOK_UP = 14;

type Found = { side: "earned" | "spent" | "imports"; whole: boolean; years: Years };
/** Goods bought abroad, which some reports give apart from the rest of what was spent. */
const IMPORTS = /\bC\.?I\.?F\b|\bimports?\b|imported/i;
/** Words that name everything spent, rather than a part of it. */
const WHOLE = /out-?go|out-?flow|\bused\b|utili[sz]ed|\btotal\b/i;

/**
 * The parts of a line. In a plain reading of a page set in columns, the line of one column runs on into
 * the next: "...of plant-based   Foreign exchange earnings   1,466   1,485   Limited acquired...".
 */
const cellsOf = (line: string): string[] => line.trim().split(/\s{3,}/).filter(Boolean);
const FIGURE_CELL = new RegExp(String.raw`^(?:${RUPEE}\s*)?(?:${FIGURE}|nil|none|[-–—])(?:\s*${UNIT_WORD})?(?:\s+(?:${RUPEE}\s*)?(?:${FIGURE}|nil|[-–—]))?\.?$`, "i");

/** The stretch of a line that speaks of money abroad: its label and the figures straight after it. */
function ownStretch(line: string): string {
  const cells = cellsOf(line);
  if (cells.length < 3) return line.trim();
  const at = cells.findIndex((c, i) => (EARNED.test(c) || SPENT.test(c) || IMPORTS.test(c)) && !FIGURE_CELL.test(c) && (/\d/.test(c.slice(-12)) || FIGURE_CELL.test(cells[i + 1] ?? "")));
  if (at < 0) return line.trim();
  const rest = cells.slice(at + 1);
  const end = rest.findIndex((c) => !FIGURE_CELL.test(c));
  return [cells[at], ...(end < 0 ? rest : rest.slice(0, end))].join("   ");
}

function labelledRow(lines: readonly string[], i: number): Found | null {
  // "Foreign exchange   18,521.97   18,760.93" with "earned in terms of actual inflows" on the line below.
  const wrapped = /^\W*(?:total\s+)?foreign\s+(?:exchange|currency)\s{2,}\S/i.test(lines[i]) ? `${lines[i + 1] ?? ""} ` : "";
  const line = `${wrapped.trim() ? `${wrapped.trim().replace(/[\d,.]+/g, "")}   ` : ""}${ownStretch(lines[i])}`;
  if (yearsIn(line).length >= 2) return null;
  const figures = new RegExp(String.raw`^(.*?)(?:[:=–-]\s*)?((?:${RUPEE}\s*)?(?:${FIGURE}|${NIL})(?:\s*${UNIT_WORD})?(?:\s+(?:${RUPEE}\s*)?(?:${FIGURE}|${NIL})(?:\s*${UNIT_WORD})?)?)\s*[.;]?\s*$`, "i").exec(line);
  if (!figures) return null;
  const label = figures[1].replace(/\([^)]*\)/g, " ");
  const earned = EARNED.test(label);
  const imports = !earned && IMPORTS.test(label);
  if ((earned === SPENT.test(label) && !imports) || label.length > 130 || /%|per\s*cent|section|rule|page|annexure/i.test(label)) return null;
  const above = lines.slice(Math.max(0, i - LOOK_UP), i);
  const unit = new RegExp(UNIT_WORD, "i").exec(`${figures[2]} `)?.[1] ?? unitAbove([...above, figures[1]]);
  const scale = unit ? scaleOf(unit) : /\d/.test(figures[2]) ? null : 1;
  if (!scale || (unit === "/-" && [...figures[2].matchAll(new RegExp(FIGURE, "g"))].some((m) => tooSmall(unit, m[0]) && number(m[0]) !== 0))) return null;
  const cells = [...figures[2].matchAll(new RegExp(`${FIGURE}|${NIL}`, "gi"))].map((m) => (/\d/.test(m[0]) ? rupees(m[0], scale) : 0));
  const order = olderFirst(above);
  const years: Years = cells.length < 2 || order === null ? [cells[0], null] : order ? [cells[1], cells[0]] : [cells[0], cells[1]];
  return { side: earned ? "earned" : imports && !WHOLE.test(label) ? "imports" : "spent", whole: WHOLE.test(label), years };
}

/** What was spent: the row that names all of it, else imports and other spending together. */
function spentOf(rows: readonly Found[]): Years | null {
  const whole = rows.find((r) => r.side === "spent" && r.whole);
  // "Outflow   —" over the lines it is made of is a heading, not a figure of nothing.
  if (whole && whole.years[0] === 0 && rows.some((r) => r.side !== "earned" && r.years[0] > 0)) return null;
  if (whole) return whole.years;
  const parts = rows.filter((r) => r.side !== "earned");
  if (!parts.some((r) => r.side === "spent")) return null;
  return parts.reduce<Years>((n, { years }) => [n[0] + years[0], n[1] === null || years[1] === null ? null : n[1] + years[1]], [0, 0]);
}

const ALONE = new RegExp(String.raw`(?:^|\s{3}|\()\W?[a-z]?\s?${UNIT_WORD}(?:\)|\s{3}|$)`, "i");

/** The unit a table is headed with: "(₹ in crores)", "Amount in Lakhs", "Rs. Million". */
function unitAbove(lines: readonly string[]): string | null {
  const heading = new RegExp(String.raw`(?:\bin\b|${RUPEE}|\()\s*(?:${RUPEE}\s*)?(?:in\s+)?${UNIT_WORD}`, "i");
  for (let i = lines.length - 1; i >= 0; i--) {
    // A sign the font lost can leave a letter alone before the unit: "v crore", "(H crore)".
    const unit = (heading.exec(`${lines[i]} `) ?? ALONE.exec(lines[i]))?.[1];
    if (unit) return unit;
  }
  return null;
}

/** "Foreign exchange earnings and outgo was NIL", "There was no foreign exchange earning or outgo". "S. No" heads a table's numbers. */
const NEITHER = /foreign\s+(?:exchange|currency)\s+(?:earnings?|earned|inflows?)\s*(?:and|or|&|\/)\s*(?:foreign\s+exchange\s+)?(?:out-?go|out-?flows?|expenditure|used|spent)(?:(?!foreign|earn|in-?flow|out-?(?:go|flow))[^.\d]){0,60}?(?:\b(?:was|were|is|are)|:|-)\s*nil\b|(?<!\bs[rl]?\.?\s*)\bno\s+foreign\s+(?:exchange|currency)\s+(?:earnings?|earned|inflows?)\s*(?:and|or|&|\/|nor)\s*(?:foreign\s+exchange\s+)?(?:out-?go|out-?flows?|expenditure|used|spent)/i;

/** "The foreign exchange earned ... was ₹ 12.50 crore and the outgo ... was Nil." */
function sentences(text: string): Found[] {
  const flat = plainSigns(text.replace(/\s+/g, " "));
  if (NEITHER.test(flat)) return (["earned", "spent"] as const).map((side) => ({ side, whole: true, years: [0, null] }));
  const says = new RegExp(String.raw`\b(earn(?:ed|ings?)|inflows?|out-?go(?:ings?)?|outflows?|used|utili[sz]ed|spent|expenditure)\b((?:(?!\b(?:earn(?:ed|ings?)|out-?go(?:ings?)?|in-?flows?|out-?flows?|used|utili[sz]ed|spent|expenditure)\b)[^₹\d]){0,110}?)\b(?:was|were|is|of|amount(?:ed|ing|s)? to|stood at|aggregat(?:ed|ing)(?: to)?|at)\s*:?\s*(?:(?:${RUPEE}\s*)?(${FIGURE})\s*${UNIT_WORD}|(nil)\b)`, "gi");
  return [...flat.matchAll(says)].flatMap((m): Found[] => {
    const scale = m[5] ? 1 : scaleOf(m[4] ?? "");
    if (!scale || (!m[5] && tooSmall(m[4], m[3]))) return [];
    return [{ side: EARNED.test(m[1]) ? "earned" : "spent", whole: true, years: [m[5] ? 0 : rupees(m[3], scale), null] }];
  });
}

/** Foreign exchange earned and spent, from one reading of a page. */
export function readForeign(text: string): Foreign | null {
  const lines = plainSigns(text).split("\n").filter((l) => l.trim());
  let best: Foreign | null = null;
  for (let i = 0; i < lines.length; i++) {
    const heading = `${lines[i]} ${lines[i + 1] ?? ""}`;
    if (!FOREIGN.test(lines[i]) || !EARNED.test(heading)) continue;
    const end = Math.min(lines.length, i + REACH);
    const rows = Array.from({ length: end - i }, (_, n) => labelledRow(lines, i + n)).filter((f): f is Found => f !== null);
    const said = rows.some((r) => r.side === "earned") && rows.some((r) => r.side !== "earned") ? [] : sentences(lines.slice(i, end).join("\n"));
    const earned = (rows.find((f) => f.side === "earned") ?? said.find((f) => f.side === "earned"))?.years ?? null;
    const found = { earned, spent: spentOf(rows) ?? spentOf(said) };
    if (!found.earned && !found.spent) continue;
    if (found.earned && found.spent) return found;
    best ??= found;
  }
  return best;
}

function agreedYears(a: Years | null, b: Years | null): Years | null {
  if (!a || !b || a[0] !== b[0]) return null;
  return [a[0], a[1] === b[1] ? a[1] : null];
}

/** What the page's own reading and any of the others both say; the fullest of those. */
export function sureForeign(own: Foreign | null, others: readonly (Foreign | null)[]): Foreign | null {
  const agreed = others.map((o) => agreedForeign(own, o)).filter((f): f is Foreign => f !== null);
  return agreed.find((f) => f.earned && f.spent) ?? agreed[0] ?? null;
}

/** What two readings of the same page both say. */
export function agreedForeign(a: Foreign | null, b: Foreign | null): Foreign | null {
  if (!a || !b) return null;
  const found = { earned: agreedYears(a.earned, b.earned), spent: agreedYears(a.spent, b.spent) };
  return found.earned || found.spent ? found : null;
}

type Row = { label: string; cells: number[]; line: number };

const MAX_CELLS = 4;

/** Table rows: a label, then one to four figures. Of four, the first two are taken: sales, then assets beside them. */
function rowsOf(lines: readonly string[]): Row[] {
  const shape = new RegExp(String.raw`^(.*?)((?:(?:^|\s+)(?:${RUPEE}\s*)?(?:${FIGURE}|[-–—])){1,${MAX_CELLS}})$`);
  return lines.flatMap((text, line): Row[] => {
    // "25 907": a comma the font lost; columns are three spaces apart, so one space is inside a figure. "Europe (2)   87,467": a footnote.
    const m = shape.exec(text.replace(/(?<=(?:^|\s)\d{1,3}) (?=\d{3}(?:\s|$))/g, ",").replace(/(?<=[a-z]\s?)\(\d\)(?=\s{2,})/i, ""));
    // A figure inside the label means two tables side by side were read as one.
    if (!m || (m[1] && !/[a-z]/i.test(m[1])) || /\d[\d,]*\.\d/.test(m[1]) || yearsIn(text).length > 0) return [];
    const all = [...m[2].matchAll(new RegExp(String.raw`(?<=^|\s|${RUPEE})(?:${FIGURE}|[-–—])(?=\s|$)`, "g"))].map((c) => (/\d/.test(c[0]) ? number(c[0]) : 0));
    if (all.length === 0 || all.length === 3) return [];
    const cells = all.slice(0, 2);
    return [{ label: m[1].replace(/^(?:\(?[ivxa-h\d]{1,4}[).]\s*|[-–—•*#]\s*)+/i, "").replace(/^[a-h]\s+(?=[A-Z])/, "").replace(/[\s:#*^@$&]+$/, "").trim(), cells, line }];
  });
}

const SUBTOTAL = /^(?:sub-?\s?)?total\b/i;

/** Rows that add up to the row after them, in every column. */
function* summed(rows: readonly Row[], most: number): Generator<{ parts: Row[]; total: Row }> {
  for (let end = 2; end < rows.length; end++) {
    const total = rows[end];
    if (!/total|revenue|sales|turnover/i.test(total.label) && total.label !== "") continue;
    for (let start = end - 2; start >= Math.max(0, end - most); start--) {
      const taken = rows.slice(start, end);
      if (taken.some((p) => p.cells.length !== total.cells.length) || total.line - taken[0].line > (end - start) * 3) break;
      // A subtotal on the way down is not a part of its own.
      const parts = taken.filter((p) => !SUBTOTAL.test(p.label));
      if (parts.length < 2) continue;
      const close = total.cells.every((t, c) => t > 0 && Math.abs(parts.reduce((n, p) => n + p.cells[c], 0) - t) <= Math.max(0.011 * parts.length, Number.isInteger(t) ? parts.length / 2 + 0.01 : 0));
      if (close) yield { parts, total };
    }
  }
}

const HOME = /^(?:(?:revenue|sales?)\s+(?:from|in|within)\s+)?(?:with)?in(?:side)?\s*-?\s*india\b|^india\b|^domestic\b/i;
const ABROAD = /outside|overseas|export|foreign|international|abroad|rest of|\bothers?\b|geograph|world|emerging|europe|americas?\b|\bu\.?s\.?a?\b|\bu\.?k\b|\bu\.?a\.?e\b|kingdom|emirates|\basia|africa|middle east|gulf|\bgcc\b|pacific|oceania|saudi|korea|netherland|\blatam\b|latin|scandinavia|nordic|\bemea\b|\bapac\b|saarc|asean|\bcis\b|turkey|russia/i;
/** Every country by its English name, for the rows of a table that lists them. */
let countries: Set<string> | null = null;
function isCountry(label: string): boolean {
  if (!countries) {
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
    const codes = letters.flatMap((a) => letters.map((b) => a + b));
    countries = new Set(codes.flatMap((c) => { const n = names.of(c); return n && n !== c && !/unknown|pseudo/i.test(n) ? [n.toLowerCase().replace(/^the /, "")] : []; }));
  }
  const name = label.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/^(?:the|sultanate of|state of|republic of|kingdom of)\s+/, "").trim();
  return countries.has(name);
}
const NOT_A_PLACE = /incentive|scrap|service|interest|product|segment|duty|drawback|freight/i;
const OTHER_TABLE = /non-?\s?current\s+assets|receivable|segment\s+assets|capital\s+expenditure|property,\s+plant|carrying\s+amount|purchases?\b|borrowings/i;
const SALES_TABLE = /revenue|sales|turnover/i;
/** "Segment revenue   Non-current assets" heads a table with sales first, and those are the figures taken. */
const isOtherTable = (line: string): boolean => OTHER_TABLE.test(line) && !(SALES_TABLE.test(line) && line.search(SALES_TABLE) < line.search(OTHER_TABLE));
/** Revenue from contracts leaves out some operating income, so it can sit a little under the sales we hold. */
const NEAR: [number, number] = [0.88, 1.05];
/** Last year's sales against this year's: outside this the column is something else. */
const LAST_YEAR: [number, number] = [0.15, 6];
const MAX_REGIONS = 26;

const placeName = (label: string): string => {
  if (HOME.test(label)) return "India";
  const name = label.replace(/^(?:revenue|sales?)\s+(?:from|in|to)\s+/i, "").replace(/\s*[({][^)}]*[)}]?.*$/, "").trim();
  if (/^exports?(?:\s+sales?)?$|^outside\s+india|^overseas$/i.test(name)) return "Outside India";
  if (/^saudi$/i.test(name)) return "Saudi Arabia";
  if (/^(?:the\s+)?netherlands?$/i.test(name)) return "Netherlands";
  const country = name.replace(/^(?:the\s+)?(?:kingdom|sultanate|state|republic)\s+of\s+/i, "");
  return (isCountry(country) ? country : name).replace(/^[a-z]/, (c) => c.toUpperCase());
};

/** Two years beat one, then more places beat fewer. */
export const worth = (r: Regions): number => (r.total[1] === null ? 0 : 100) + r.rows.length;

/** Sales by region, checked against the total under them and the company's own sales (`sales`, in rupees). */
export function readRegions(text: string, sales: number): Regions | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  let best: Regions | null = null;
  for (const { parts, total } of summed(rowsOf(lines), MAX_REGIONS)) {
    if (parts.filter((p) => HOME.test(p.label)).length !== 1) continue;
    if (!parts.every((p) => (HOME.test(p.label) || ABROAD.test(p.label) || isCountry(p.label)) && !NOT_A_PLACE.test(p.label))) continue;
    const above = lines.slice(Math.max(0, parts[0].line - 10), parts[0].line);
    const nearest = [...above].reverse().find((l) => SALES_TABLE.test(l) || OTHER_TABLE.test(l));
    if (OTHER_TABLE.test(total.label) || (nearest ? isOtherTable(nearest) : !SALES_TABLE.test(total.label))) continue;
    const order = total.cells.length === 2 && olderFirst(above) === true ? [1, 0] : [0, 1];
    const at = (row: Row, c: number) => row.cells[order[c]] ?? null;
    const scale = [1, 1e3, 1e5, 1e6, 1e7, 1e9].find((s) => { const share = (at(total, 0)! * s) / sales; return share >= NEAR[0] && share <= NEAR[1]; });
    if (!scale) continue;
    const money = (n: number | null) => (n === null ? null : Math.round(n * scale));
    // A second column of percentages is not last year's sales.
    const share = (at(total, 1) ?? 0) / at(total, 0)!;
    const last = (row: Row) => (share >= LAST_YEAR[0] && share <= LAST_YEAR[1] ? money(at(row, 1)) : null);
    const found: Regions = { rows: parts.map((p) => ({ name: placeName(p.label), now: money(at(p, 0))!, before: last(p) })), total: [money(at(total, 0))!, last(total)] };
    if (!best || worth(found) > worth(best)) best = found;
  }
  return best;
}

const COUNTS: Record<string, number> = { one: 1, single: 1, a: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const MAX_SAID = 320;

/** The sentence itself, without the heading, the list number or the table that a page puts in front of it. */
function sentenceIn(part: string): string {
  const afterTable = part.replace(/^.*(?:\d[\d,]*\.\d+\s+){2,}/, "");
  return afterTable
    .replace(/^.*?(?:[Mm]ajor|[Ll]argest|[Ss]ignificant|[Kk]ey)\s+[Cc]ustomers?(?:\s*\([^)]*\))?\s*:?\s+(?=[A-Z(]|[ivx]+\))/, "")
    .replace(/^(?:\(?[ivxa-z\d]{1,4}[).]\s*|\d{1,2}\s+(?=[A-Z])|Notes?\s*:\s*)+/i, "").trim();
}

/** "aggregates to Rs 13,926": the unit was in a heading the sentence does not carry, so a reader would be misled. */
const bareAmount = (said: string): boolean =>
  [...said.matchAll(new RegExp(String.raw`(?:₹|\bRs|\bINR)\s*[₹\d][\d,]*(?:\.\d+)?`, "g"))].some((m) => !new RegExp(String.raw`^\s*${UNIT_WORD}`, "i").test(said.slice(m.index + m[0].length)));

/** How many customers bring a tenth of sales or more, in the company's own sentence. */
export function readCustomers(text: string): LargeCustomers | null {
  const flat = text.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").replace(/\b(Rs|No|Nos|Ltd|Co|viz)\./g, "$1").replace(/(?:`|\bH)(?=\s?\d)/g, "₹");
  for (const part of flat.split(/(?<=[a-z)%\d]\.)\s+(?=[(A-Z\d•])/)) {
    const said = sentenceIn(part);
    const tenth = /\b(?:10|ten)\s*(?:%|per\s*cent|percent)/i.exec(said);
    if (!tenth || said.length > MAX_SAID || !/customer/i.test(said) || !/revenue|sales|turnover/i.test(said) || !/^[A-Z]/.test(said) || /receivable|appreciat|depreciat|strengthen|target|\baim|\bgoal|ensur|respective\s+segment/i.test(said)) continue;
    const count = /(?:\bno\b|\bnot\b|\bnone\b|\bnil\b|\bneither\b)/i.test(said) ? 0 : countOf(said);
    if (count !== null) return { count, said: bareAmount(said) ? null : /[.]$/.test(said) ? said : `${said}.` };
  }
  return null;
}

function countOf(said: string): number | null {
  const m = /\b(one|single|a|two|three|four|five|six|seven|\d{1,2})\s*(?:\(\w+\)\s*)?(?:major |single |external |large |significant |individual )*(?:customers?|parties)\b/i.exec(said);
  if (!m) return null;
  const n = COUNTS[m[1].toLowerCase()] ?? Number(m[1]);
  return n > 0 && n <= 10 ? n : null;
}

const RESEARCH = /research\s*(?:and|&)\s*development|\bR\s*&\s*D\b/i;

/** Money spent on research: running and capital costs that add up to the total printed under them. */
export function readResearch(text: string): Years | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const { parts, total } of summed(rowsOf(lines), 3)) {
    if (FOREIGN.test(parts.map((p) => p.label).join(" "))) continue;
    if (parts.length !== 2 || !parts.some((p) => /\bcapital\b/i.test(p.label)) || !parts.some((p) => /revenue|recurring|current/i.test(p.label))) continue;
    const above = lines.slice(Math.max(0, parts[0].line - LOOK_UP), parts[0].line);
    if (!above.some((l) => RESEARCH.test(l)) && !RESEARCH.test(total.label)) continue;
    const scale = scaleOf(unitAbove(above) ?? "");
    if (!scale) continue;
    const [now, before] = total.cells.map((c) => Math.round(c * scale));
    if (before === undefined) return [now, null];
    const order = olderFirst(above);
    return order === null ? [now, null] : order ? [before, now] : [now, before];
  }
  return null;
}

/** One page as the three readers saw it: its columns kept apart, laid out as printed, and in reading order. */
export type ReportPage = { kinds: readonly string[]; own: string; others: readonly string[] };
export type ReportFacts = { foreign: Foreign | null; regions: Regions | null; customers: LargeCustomers | null; research: Years | null };

/** More foreign exchange earned or spent than this many times the year's sales is a misread unit. */
const MOST_FOREIGN = 3;
const MOST_RESEARCH = 0.6;

/** Everything a report says, from the pages that speak of it. `sales` is the year's sales in rupees, when we hold them. */
export function readReport(pages: readonly ReportPage[], sales: number | null): ReportFacts {
  const about = (kind: string) => pages.filter((p) => p.kinds.includes(kind));
  const fits = (years: Years | null, most: number) => years && (!sales || years[0] <= most * sales) ? years : null;
  const abroad = about("foreign").map((p) => sureForeign(readForeign(p.own), p.others.map(readForeign))).filter((f): f is Foreign => f !== null)
    .map((f) => ({ earned: fits(f.earned, MOST_FOREIGN), spent: fits(f.spent, MOST_FOREIGN) })).filter((f) => f.earned || f.spent);
  const regions = sales ? about("regions").map((p) => readRegions(p.own, sales)).filter((r): r is Regions => r !== null) : [];
  // The notes come at the end of a report, the group's after the parent's: the last word on customers is the group's.
  const customers = about("customers").map((p) => readCustomers(p.own)).filter((c): c is LargeCustomers => c !== null);
  const research = about("research").map((p) => fits(readResearch(p.own), MOST_RESEARCH)).find((r) => r !== null) ?? null;
  return {
    foreign: abroad.find((f) => f.earned && f.spent) ?? abroad[0] ?? null,
    regions: regions.reduce<Regions | null>((best, r) => (!best || worth(r) >= worth(best) ? r : best), null),
    customers: customers.at(-1) ?? null,
    research,
  };
}
