/**
 * Who grows, uses and ships the world's main crops, from the US Department of Agriculture's
 * monthly World Agricultural Supply and Demand Estimates (public domain): three seasons, the last
 * of them the department's own projection, which the pages label as such.
 */
const CROPS: { title: RegExp; slug: string; name: string; symbol: string | null }[] = [
  { title: /^World Wheat Supply/, slug: "wheat", name: "Wheat", symbol: "ZW=F" },
  { title: /^World Rice Supply/, slug: "rice", name: "Rice", symbol: null },
  { title: /^World Corn Supply/, slug: "corn", name: "Corn", symbol: "ZC=F" },
  { title: /^World Soybean Supply/, slug: "soybean", name: "Soybean", symbol: "ZS=F" },
  { title: /^World Soybean Oil Supply/, slug: "soybean-oil", name: "Soybean oil", symbol: null },
  { title: /^World Cotton Supply/, slug: "cotton", name: "Cotton", symbol: "CT=F" },
];
/** Rows that add several countries together. The European Union stays: it trades as one. */
const GROUPS = /^(Major |Total |World Less|N\. |North Africa|S\. |Sel\. |C\. |Southeast Asia|Central Asia|Afr\. )/;
const MEASURES: Record<string, keyof FarmFigures> = {
  "Production": "production", "Domestic Total": "use", "Total Domestic": "use", "Domestic Use": "use", "Exports": "exports", "Imports": "imports", "Ending Stocks": "stocks",
};
const UNITS: Record<string, string> = { "Million Metric Tons": "million tonnes", "Million 480-Pound Bales": "million bales of 218 kg" };
/** The report comes out around the tenth, so early in a month the newest is last month's. */
const MONTHS_TRIED = 3;

type Seasons = (number | null)[];
export type FarmFigures = { production: Seasons; use: Seasons; exports: Seasons; imports: Seasons; stocks: Seasons };
export type FarmCrop = { slug: string; name: string; symbol: string | null; unit: string; seasons: string[]; flags: string[]; world: FarmFigures; countries: ({ name: string } & FarmFigures)[] };
export type FarmSupply = { released: string; crops: FarmCrop[] };

/** This month's file and the ones before it, newest first. The CSV of the same report refuses programs; this one does not. */
export function farmReportUrls(today: Date): string[] {
  return Array.from({ length: MONTHS_TRIED }, (_, i) => {
    const [year, month] = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1)).toISOString().split("-");
    return `https://www.usda.gov/oce/commodity/wasde/wasde${month}${year.slice(2)}.xml`;
  });
}

/** `made`: the order of the page, on which this month's projection stands after last month's. */
type Row = { title: string; measure: keyof FarmFigures; region: string; season: string; flag: string; value: number; unit: string; made: number };

const FIELD = /\b(sub_report_title|sub_report_subtitle|region_header|region|attribute|cell_value)\d*="([^"]*)"/g;
/** A footnote mark alone in a cell: a little, but less than the table can print ("3/ Less than 5,000 bales"). */
const TRACE = /^\s*\d+\/\s*$/;
/** Without line breaks inside a heading, and without the marks of footnotes ("World  3/", "Loss /2"). */
const clean = (text: string): string => text.replace(/&#x[0-9A-F]+;/gi, " ").replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+(?:\d+\/|\/\d+)(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();

/** Every figure with the title, season, region and measure it stands under. */
function readRows(xml: string): Row[] {
  const rows: Row[] = [];
  const at: Record<string, string> = {};
  for (const [, field, text] of xml.matchAll(FIELD)) {
    if (field !== "cell_value") { at[field] = clean(text); continue; }
    const [, season = "", flag = ""] = /^(\d{4}\/\d{2})\s*(.*)$/.exec(at.region_header ?? "") ?? [];
    const measure = MEASURES[at.attribute ?? ""], printed = TRACE.test(text) ? "0" : clean(text), figure = Number(printed.replace(/,/g, ""));
    if (!measure || !season || !at.region || !printed || !Number.isFinite(figure)) continue;
    rows.push({ title: at.sub_report_title ?? "", measure, region: at.region, season, flag, value: figure, unit: (at.sub_report_subtitle ?? "").replace(/[()]/g, ""), made: rows.length });
  }
  return rows;
}

function figures(rows: Row[], seasons: string[]): FarmFigures {
  // A projection can appear twice, last month's beside this month's: the newest counts.
  const find = (measure: keyof FarmFigures): Seasons => seasons.map((s) => rows.filter((r) => r.measure === measure && r.season === s).sort((a, b) => b.made - a.made)[0]?.value ?? null);
  return { production: find("production"), use: find("use"), exports: find("exports"), imports: find("imports"), stocks: find("stocks") };
}

const newest = (seasons: Seasons): number => [...seasons].reverse().find((v) => v !== null) ?? 0;

/** The world tables of the report released that day, or null when the text is not the department's file. */
export function parseFarmSupply(xml: string, released: string): FarmSupply | null {
  const rows = readRows(xml);
  const crops = CROPS.flatMap(({ title, ...crop }): FarmCrop[] => {
    const own = rows.filter((r) => title.test(r.title));
    if (own.length === 0) return [];
    const seasons = [...new Set(own.map((r) => r.season))].sort();
    const names = [...new Set(own.map((r) => r.region))].filter((n) => n !== "World" && !GROUPS.test(n));
    const countries = names.map((name) => ({ name: name === "Burma" ? "Myanmar" : name, ...figures(own.filter((r) => r.region === name), seasons) }));
    return [{
      ...crop, unit: UNITS[own[0].unit] ?? own[0].unit.toLowerCase(), seasons,
      flags: seasons.map((s) => own.find((r) => r.season === s)?.flag ?? ""),
      world: figures(own.filter((r) => r.region === "World"), seasons),
      countries: countries.sort((a, b) => newest(b.production) - newest(a.production)),
    }];
  });
  return crops.length > 0 ? { released, crops } : null;
}
