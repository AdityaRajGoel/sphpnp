/**
 * Who pumps the world's oil, who burns it, what is offline and what is in store, from the US
 * Energy Information Administration's Short-Term Energy Outlook file (public domain): one JSON
 * object a line, each a series of months newest first. The file runs on into forecasts, so every
 * figure here stops at the last month the agency marks as history.
 */
export const OIL_URL = "https://www.eia.gov/opendata/bulk/STEO.zip";

/** The agency's country codes in its "petroleum and other liquids" series; anything else there is a group of countries. */
const COUNTRIES: Record<string, string> = {
  AE: "United Arab Emirates", AG: "Algeria", AJ: "Azerbaijan", AO: "Angola", AR: "Argentina", AS: "Australia", BA: "Bahrain", BR: "Brazil", BX: "Brunei",
  CA: "Canada", CD: "Chad", CF: "Congo", CH: "China", CO: "Colombia", EC: "Ecuador", EG: "Egypt", EK: "Equatorial Guinea", GB: "Gabon", GH: "Ghana", GY: "Guyana",
  ID: "Indonesia", IN: "India", IR: "Iran", IZ: "Iraq", JA: "Japan", KU: "Kuwait", KZ: "Kazakhstan", LY: "Libya", MU: "Oman", MX: "Mexico", MY: "Malaysia",
  NI: "Nigeria", NO: "Norway", OD: "South Sudan", PE: "Peru", QA: "Qatar", RS: "Russia", SA: "Saudi Arabia", SU: "Sudan", SY: "Syria", TC: "United Arab Emirates",
  TX: "Turkmenistan", UK: "United Kingdom", US: "United States", VE: "Venezuela", VM: "Vietnam", YM: "Yemen",
};
const TREND_MONTHS = 60;
const STOCKS = { us: "PASC_US", rich: "PASC_OECD_T3" } as const;

export type OilRow = { code: string; name: string; now: number; yearAgo: number | null };
export type OilYear = { code: string; name: string; now: number; before: number };
export type OilSupply = {
  /** "2026-08": the last month known for every producer. */
  month: string;
  updated: string | null;
  world: { now: number; yearAgo: number | null };
  producers: OilRow[];
  trend: { month: string; world: number; US: number | null; SA: number | null; RS: number | null }[];
  consumers: { year: number; world: { now: number; before: number } | null; rows: OilYear[] } | null;
  outages: { month: string; rows: OilRow[] } | null;
  /** What OPEC could add within a month, million barrels a day. */
  spare: { month: string; now: number; yearAgo: number | null } | null;
  /** Commercial stocks in million barrels: the US, and the OECD's members together. */
  stocks: { key: keyof typeof STOCKS; month: string; now: number; yearAgo: number | null }[];
};

type Series = { months: Map<string, number>; last: string; updated: string | null };
const tidy = (v: number) => Number(v.toFixed(2));
const yearBefore = (month: string) => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;
const dashed = (month: string) => `${month.slice(0, 4)}-${month.slice(4)}`;

function readSeries(text: string): Map<string, Series> {
  const wanted = /^\{"series_id":\s*"STEO\.((?:PAPR|PATC|PADI)_[A-Z]+|COPS_OPEC|PASC_US|PASC_OECD_T3)\.M"/;
  const out = new Map<string, Series>();
  for (const line of text.split("\n")) {
    const id = wanted.exec(line)?.[1];
    if (!id) continue;
    let json: { data?: [string, unknown][]; lastHistoricalPeriod?: unknown; last_updated?: unknown };
    try { json = JSON.parse(line); } catch { continue; }
    const last = json.lastHistoricalPeriod;
    if (typeof last !== "string" || !/^\d{6}$/.test(last)) continue;
    const months = new Map((json.data ?? []).flatMap(([month, value]): [string, number][] => (typeof value === "number" && month <= last ? [[month, value]] : [])));
    if (months.has(last)) out.set(id, { months, last, updated: typeof json.last_updated === "string" ? json.last_updated.slice(0, 10) : null });
  }
  return out;
}

const at = (s: Series | undefined, month: string): number | null => { const v = s?.months.get(month); return v === undefined ? null : tidy(v); };
const rowsAt = (series: Map<string, Series>, prefix: string, month: string): OilRow[] =>
  Object.entries(COUNTRIES).flatMap(([code, name]): OilRow[] => {
    const now = at(series.get(`${prefix}_${code}`), month);
    return now === null ? [] : [{ code, name, now, yearAgo: at(series.get(`${prefix}_${code}`), yearBefore(month)) }];
  }).sort((a, b) => b.now - a.now);

function yearAverage(s: Series | undefined, year: number): number | null {
  const values = Array.from({ length: 12 }, (_, i) => s?.months.get(`${year}${String(i + 1).padStart(2, "0")}`));
  return values.some((v) => v === undefined) ? null : tidy((values as number[]).reduce((a, b) => a + b, 0) / 12);
}

function consumers(series: Map<string, Series>): OilSupply["consumers"] {
  const world = series.get("PATC_WORLD");
  if (!world) return null;
  const year = Number(world.last.slice(0, 4)) - (world.last.endsWith("12") ? 0 : 1);
  const average = (s: Series | undefined) => { const [now, before] = [yearAverage(s, year), yearAverage(s, year - 1)]; return now !== null && before !== null ? { now, before } : null; };
  const rows = Object.entries(COUNTRIES).flatMap(([code, name]): OilYear[] => { const v = average(series.get(`PATC_${code}`)); return v ? [{ code, name, ...v }] : []; }).sort((a, b) => b.now - a.now);
  return rows.length > 0 ? { year, world: average(world), rows } : null;
}

const single = (s: Series | undefined) => (s ? { month: dashed(s.last), now: at(s, s.last)!, yearAgo: at(s, yearBefore(s.last)) } : null);

/** The report, or null when the text is not the agency's file. */
export function parseOilSupply(text: string): OilSupply | null {
  const series = readSeries(text);
  const world = series.get("PAPR_WORLD");
  if (!world) return null;
  const producers = rowsAt(series, "PAPR", world.last);
  if (producers.length === 0) return null;
  const outageMonth = series.get("PADI_OPEC")?.last;
  const trend = [...world.months.keys()].sort().slice(-TREND_MONTHS).map((m) => ({ month: dashed(m), world: at(world, m)!, US: at(series.get("PAPR_US"), m), SA: at(series.get("PAPR_SA"), m), RS: at(series.get("PAPR_RS"), m) }));
  return {
    month: dashed(world.last),
    updated: world.updated,
    world: { now: at(world, world.last)!, yearAgo: at(world, yearBefore(world.last)) },
    producers,
    trend,
    consumers: consumers(series),
    outages: outageMonth ? { month: dashed(outageMonth), rows: rowsAt(series, "PADI", outageMonth).filter((r) => r.now > 0) } : null,
    spare: single(series.get("COPS_OPEC")),
    stocks: (Object.keys(STOCKS) as (keyof typeof STOCKS)[]).flatMap((key) => { const v = single(series.get(STOCKS[key])); return v ? [{ key, ...v }] : []; }),
  };
}
