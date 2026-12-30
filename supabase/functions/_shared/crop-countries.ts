/**
 * Crops that matter to India and are not in the monthly world report we already show, from the
 * US Department of Agriculture's PSD database: one row for each country, season and figure.
 */
export const PSD = "https://api.fas.usda.gov/api/psd";
export const PSD_COUNTRIES_URL = `${PSD}/countries`;
export const psdUrl = (commodity: string, year: number) => `${PSD}/commodity/${commodity}/country/all/year/${year}`;

export const CROPS = [
  { code: "0612000", slug: "sugar", name: "Sugar" },
  { code: "4243000", slug: "palm-oil", name: "Palm oil" },
  { code: "4236000", slug: "sunflower-oil", name: "Sunflower oil" },
  { code: "2226000", slug: "rapeseed", name: "Rapeseed and mustard seed" },
  { code: "4239100", slug: "rapeseed-oil", name: "Rapeseed and mustard oil" },
  { code: "0813600", slug: "rapeseed-meal", name: "Rapeseed and mustard meal" },
  { code: "2221000", slug: "groundnut", name: "Groundnut" },
  { code: "0459100", slug: "millet", name: "Millet" },
  { code: "0459200", slug: "sorghum", name: "Sorghum (jowar)" },
  { code: "0430000", slug: "barley", name: "Barley" },
  { code: "0711100", slug: "coffee", name: "Coffee" },
] as const;
export type CropDef = (typeof CROPS)[number];

const SEASONS = 5;
/** The department first puts figures on a new season in May. */
const NEW_SEASON_MONTH = 4;
const SHOWN = 10;
const INDIA = "IN";
const WORLD = "00";
const UNITS: Record<number, string> = { 8: "million tonnes", 2: "million 60 kg bags" };
/** The source counts in thousands. */
const THOUSAND = 1000;
/** Attribute ids; sugar has no "domestic consumption" and calls its total use "total disappearance". */
const ATTRIBUTES = { production: [28], use: [125, 126], imports: [57], exports: [88], begin: [20], stocks: [176] } as const;
type Measure = keyof typeof ATTRIBUTES;
const MEASURES = Object.keys(ATTRIBUTES) as Measure[];
const RANKED = ["production", "use", "imports", "exports"] as const;
const NAMES: Record<string, string> = { "Korea, South": "South Korea", "Korea, North": "North Korea", Burma: "Myanmar" };

export type CropFigures = Record<Measure, number | null>;
export type CropCountries = {
  slug: string; name: string; unit: string; released: string; seasons: string[];
  world: Record<Measure, (number | null)[]>;
  india: Record<Measure, (number | null)[]> | null;
  /** India's place among countries in the newest season. */
  ranks: Record<(typeof RANKED)[number], number | null>;
  countries: ({ name: string } & CropFigures)[];
};
export type CropsByCountry = { released: string; crops: CropCountries[] };

type Row = { countryCode: string; marketYear: string; calendarYear: string; month: string; attributeId: number; unitId: number; value: number };
/** Country code to that country's rows of one season, by attribute. */
type Season = { year: string; countries: Map<string, Map<number, number>> };

export function cropYears(today: Date): number[] {
  const newest = today.getUTCFullYear() - (today.getUTCMonth() >= NEW_SEASON_MONTH ? 0 : 1);
  // One more than is shown: the newest may have no figures for some weeks yet.
  return Array.from({ length: SEASONS + 1 }, (_, i) => newest - SEASONS + i);
}

export function psdNames(json: unknown): Map<string, string> {
  const rows = Array.isArray(json) ? (json as { countryCode?: string; countryName?: string }[]) : [];
  const names = new Map(rows.flatMap((r): [string, string][] => (r.countryCode && r.countryName ? [[r.countryCode, NAMES[r.countryName] ?? r.countryName]] : [])));
  if (names.size === 0) throw new Error("PSD: the list of countries has changed");
  return names;
}

function checked(json: unknown): Row[] {
  if (!Array.isArray(json)) throw new Error("PSD: the answer is not a list");
  for (const r of json as Row[]) {
    if (typeof r.value !== "number" || typeof r.countryCode !== "string" || typeof r.attributeId !== "number") throw new Error("PSD: a row has no number for its value");
  }
  return json as Row[];
}

function seasonOf(rows: Row[]): Season {
  const countries = new Map<string, Map<number, number>>();
  for (const r of rows) {
    if (r.countryCode === WORLD) continue;
    countries.set(r.countryCode, (countries.get(r.countryCode) ?? new Map<number, number>()).set(r.attributeId, r.value));
  }
  return { year: rows[0].marketYear, countries };
}

const pick = (values: Map<number, number> | undefined, measure: Measure): number | null => {
  const id = ATTRIBUTES[measure].find((a) => values?.has(a));
  return id === undefined ? null : values!.get(id)!;
};
const millions = (v: number | null) => (v === null ? null : Number((v / THOUSAND).toFixed(3)));
const figures = (values: Map<number, number> | undefined): CropFigures => Object.fromEntries(MEASURES.map((m) => [m, millions(pick(values, m))])) as CropFigures;

function worldOf({ countries }: Season): CropFigures {
  const total = (measure: Measure) => {
    const known = [...countries.values()].flatMap((v) => { const n = pick(v, measure); return n === null ? [] : [n]; });
    return known.length > 0 ? known.reduce((a, b) => a + b, 0) : null;
  };
  return Object.fromEntries(MEASURES.map((m) => [m, millions(total(m))])) as CropFigures;
}

/** 1 for the largest; none where India has nothing of it. */
function rankOf({ countries }: Season, measure: Measure): number | null {
  const india = pick(countries.get(INDIA), measure);
  if (!india) return null;
  return 1 + [...countries.values()].filter((v) => (pick(v, measure) ?? 0) > india).length;
}

const bySeason = (rows: CropFigures[]): Record<Measure, (number | null)[]> => Object.fromEntries(MEASURES.map((m) => [m, rows.map((r) => r[m])])) as Record<Measure, (number | null)[]>;
const seasonLabel = (year: string) => `${year}/${String((Number(year) + 1) % 100).padStart(2, "0")}`;

function topCountries({ countries }: Season, names: Map<string, string>): CropCountries["countries"] {
  const ranked = [...countries].sort(([, a], [, b]) => (pick(b, "production") ?? 0) - (pick(a, "production") ?? 0));
  return ranked.filter(([code], i) => i < SHOWN || code === INDIA).map(([code, values]) => ({ name: names.get(code) ?? code, ...figures(values) }));
}

/** One crop from one answer a season, oldest first; a season not yet started answers with nothing. */
export function parseCrop(crop: CropDef, answers: unknown[], names: Map<string, string>): CropCountries {
  const lists = answers.map(checked).filter((rows) => rows.length > 0).slice(-SEASONS);
  if (lists.length === 0) throw new Error(`PSD: no figures for ${crop.name}`);
  const rows = lists.flat();
  // Area and yield rows come in other units; the six figures we keep must share one.
  const wanted = new Set<number>(Object.values(ATTRIBUTES).flat());
  const units = new Set(rows.filter((r) => wanted.has(r.attributeId)).map((r) => r.unitId));
  const unit = units.size === 1 ? UNITS[[...units][0]] : undefined;
  if (units.size > 0 && !unit) throw new Error(`PSD: ${crop.name} is in a unit we do not know`);
  const seasons = lists.map(seasonOf);
  const world = seasons.map(worldOf);
  if (!unit || world.some((w) => w.production === null || w.use === null)) throw new Error(`PSD: ${crop.name} has no production or use figures`);
  const newest = seasons[seasons.length - 1];
  const released = rows.reduce((last, r) => { const at = `${r.calendarYear}-${r.month.padStart(2, "0")}`; return at > last ? at : last; }, "");
  return {
    slug: crop.slug, name: crop.name, unit, released,
    seasons: seasons.map((s) => seasonLabel(s.year)),
    world: bySeason(world),
    india: seasons.some((s) => s.countries.has(INDIA)) ? bySeason(seasons.map((s) => figures(s.countries.get(INDIA)))) : null,
    ranks: Object.fromEntries(RANKED.map((m) => [m, rankOf(newest, m)])) as CropCountries["ranks"],
    countries: topCountries(newest, names),
  };
}

export function parseCropsByCountry(crops: CropCountries[]): CropsByCountry {
  if (crops.length === 0) throw new Error("PSD: no crops");
  return { released: crops.reduce((last, c) => (c.released > last ? c.released : last), ""), crops };
}
