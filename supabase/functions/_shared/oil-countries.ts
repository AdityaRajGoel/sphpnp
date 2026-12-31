/**
 * Crude oil by country from the JODI Oil World Database: what each country says it produced,
 * imported, exported, refined and held, month by month, in one large CSV for each year.
 */
const FILES = "https://www.jodidata.org/_resources/files/downloads/oil-data/annual-csv/primary/";
const HEADER = "REF_AREA,TIME_PERIOD,ENERGY_PRODUCT,FLOW_BREAKDOWN,UNIT_MEASURE,OBS_VALUE,ASSESSMENT_CODE";
/** Older than this against the newest month anywhere, a country has stopped reporting. */
const BEHIND_MONTHS = 12;

const FLOWS = { INDPROD: "produced", TOTIMPSB: "imported", TOTEXPSB: "exported", REFINOBS: "refined", CLOSTLV: "stocks" } as const;
const DAILY = ["produced", "imported", "exported", "refined"] as const;
/** Intl's names that read oddly, or differ from how our country pages spell them. */
const NAMES: Record<string, string> = { HK: "Hong Kong", MM: "Myanmar", TR: "Turkey", TT: "Trinidad and Tobago" };

/** Thousand barrels a day; stocks are thousand barrels, because a level has no daily rate. */
export type OilFlows = { produced: number | null; imported: number | null; exported: number | null; refined: number | null; stocks: number | null };
export type OilPoint = { code: string; month: string; flow: keyof OilFlows; value: number };
export type OilCountry = { code: string; name: string; month: string; now: OilFlows; yearAgo: OilFlows };
export type OilByCountry = { month: string; countries: OilCountry[] };

/** Where a year's file may be: the running year has its own name, which a finished year loses. */
export const jodiUrls = (year: number, current: boolean): string[] => (current ? [`${FILES}primaryyear${year}.csv`] : [`${FILES}${year}.csv`, `${FILES}primaryyear${year}.csv`]);

/** A line scan, not a CSV parser: the file is 10 MB and the function has little processor time. */
export function scanJodi(text: string): OilPoint[] {
  if (text.slice(0, HEADER.length) !== HEADER) throw new Error("not the JODI oil file: the header has changed");
  const wanted = /^([A-Z]{2}),(\d{4}-\d{2}),CRUDEOIL,(INDPROD|TOTIMPSB|TOTEXPSB|REFINOBS|CLOSTLV),(KBD|KBBL),([^,\r\n]*),/gm;
  const points: OilPoint[] = [];
  let matched = 0;
  for (const [, code, month, flowId, unit, raw] of text.matchAll(wanted)) {
    const flow = FLOWS[flowId as keyof typeof FLOWS];
    if (unit !== (flow === "stocks" ? "KBBL" : "KBD")) continue;
    matched += 1;
    if (raw === "-" || raw === "x") continue;
    const value = Number(raw);
    if (raw === "" || !Number.isFinite(value)) throw new Error(`not the JODI oil file: a figure reads "${raw}"`);
    points.push({ code, month, flow, value: Number(value.toFixed(1)) });
  }
  if (matched === 0) throw new Error("the JODI file holds no crude oil lines we know");
  return points;
}

const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));
const yearBefore = (month: string) => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
const empty = (): OilFlows => ({ produced: null, imported: null, exported: null, refined: null, stocks: null });

function countryName(code: string): string {
  return NAMES[code] ?? new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
}

type Months = Map<string, OilFlows>;

function byCountry(points: OilPoint[]): Map<string, Months> {
  const countries = new Map<string, Months>();
  for (const { code, month, flow, value } of points) {
    const months = countries.get(code) ?? new Map<string, OilFlows>();
    months.set(month, { ...(months.get(month) ?? empty()), [flow]: value });
    countries.set(code, months);
  }
  return countries;
}

/** Stocks alone do not make a month: they come in on their own timetable. */
const newestMonth = (months: Months): string => [...months].reduce((newest, [month, flows]) => (month > newest && DAILY.some((f) => flows[f] !== null) ? month : newest), "");

export function oilByCountry(points: OilPoint[]): OilByCountry {
  const found = [...byCountry(points)].flatMap(([code, months]) => {
    const month = newestMonth(months);
    return month ? [{ code, name: countryName(code), month, now: months.get(month)!, yearAgo: months.get(yearBefore(month)) ?? empty() }] : [];
  });
  const newest = found.reduce((last, c) => (c.month > last ? c.month : last), "");
  if (!newest) throw new Error("the JODI file has no month with figures");
  const countries = found.filter((c) => monthNumber(newest) - monthNumber(c.month) <= BEHIND_MONTHS)
    .sort((a, b) => (b.now.produced ?? -1) - (a.now.produced ?? -1) || (b.now.refined ?? -1) - (a.now.refined ?? -1));
  return { month: newest, countries };
}
