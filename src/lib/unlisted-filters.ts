import type { UnlistedCompany } from "@/lib/unlisted";

export type PriceBand = "all" | "under-100" | "100-500" | "500-2000" | "over-2000" | "on-request";
export type MinimumBand = "all" | "under-25k" | "25k-1l" | "1l-5l" | "over-5l";
export type UnlistedSort = "az" | "price-asc" | "price-desc" | "minimum-asc";

export interface UnlistedFilters {
  query: string;
  /** A sector name, or "" for every sector. */
  sector: string;
  price: PriceBand;
  minimum: MinimumBand;
  sort: UnlistedSort;
}

export const DEFAULT_UNLISTED_FILTERS: UnlistedFilters = { query: "", sector: "", price: "all", minimum: "all", sort: "az" };
const MAX_QUERY = 60;

export const PRICE_BANDS: ReadonlyArray<{ id: PriceBand; label: string; min?: number; max?: number }> = [
  { id: "all", label: "Any price" },
  { id: "under-100", label: "Under ₹100", max: 100 },
  { id: "100-500", label: "₹100 to ₹500", min: 100, max: 500 },
  { id: "500-2000", label: "₹500 to ₹2,000", min: 500, max: 2000 },
  { id: "over-2000", label: "Over ₹2,000", min: 2000 },
  { id: "on-request", label: "Price on request" },
];

export const MINIMUM_BANDS: ReadonlyArray<{ id: MinimumBand; label: string; min?: number; max?: number }> = [
  { id: "all", label: "Any minimum" },
  { id: "under-25k", label: "Minimum under ₹25,000", max: 25_000 },
  { id: "25k-1l", label: "₹25,000 to ₹1 lakh", min: 25_000, max: 100_000 },
  { id: "1l-5l", label: "₹1 lakh to ₹5 lakh", min: 100_000, max: 500_000 },
  { id: "over-5l", label: "Over ₹5 lakh", min: 500_000 },
];

export const SORTS: ReadonlyArray<{ id: UnlistedSort; label: string }> = [
  { id: "az", label: "Name, A to Z" },
  { id: "price-asc", label: "Price, low to high" },
  { id: "price-desc", label: "Price, high to low" },
  { id: "minimum-asc", label: "Lowest minimum investment" },
];

const inBand = (value: number, band: { min?: number; max?: number }) => (band.min === undefined || value >= band.min) && (band.max === undefined || value < band.max);
/** One lot at the estimated price, the smallest usual purchase; null without both. */
export const minimumInvestment = (c: UnlistedCompany): number | null => (c.indicative && c.lotSize ? c.indicative.price * c.lotSize : null);
const minimumOf = minimumInvestment;
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function matchesQuery(c: UnlistedCompany, query: string): boolean {
  const terms = words(query);
  if (terms.length === 0) return true;
  const haystack = [...words(c.name), ...words(c.sector ?? "")];
  return terms.every((t) => haystack.some((w) => w.startsWith(t)));
}

function matchesPrice(c: UnlistedCompany, id: PriceBand): boolean {
  if (id === "all") return true;
  if (id === "on-request") return c.indicative === null;
  const band = PRICE_BANDS.find((b) => b.id === id);
  return c.indicative !== null && band !== undefined && inBand(c.indicative.price, band);
}

function matchesMinimum(c: UnlistedCompany, id: MinimumBand): boolean {
  if (id === "all") return true;
  const band = MINIMUM_BANDS.find((b) => b.id === id);
  const minimum = minimumOf(c);
  return minimum !== null && band !== undefined && inBand(minimum, band);
}

/** Ascending by a value, companies without one last, ties A to Z. */
const byValue = (value: (c: UnlistedCompany) => number | null, direction: 1 | -1) => (a: UnlistedCompany, b: UnlistedCompany) => {
  const x = value(a), y = value(b);
  if (x === null || y === null) return x === y ? a.name.localeCompare(b.name) : x === null ? 1 : -1;
  return (x - y) * direction || a.name.localeCompare(b.name);
};

const SORTERS: Record<UnlistedSort, (a: UnlistedCompany, b: UnlistedCompany) => number> = {
  az: (a, b) => a.name.localeCompare(b.name),
  "price-asc": byValue((c) => c.indicative?.price ?? null, 1),
  "price-desc": byValue((c) => c.indicative?.price ?? null, -1),
  "minimum-asc": byValue(minimumOf, 1),
};

export function filterUnlisted(companies: readonly UnlistedCompany[], f: UnlistedFilters): UnlistedCompany[] {
  return companies
    .filter((c) => matchesQuery(c, f.query) && (!f.sector || c.sector === f.sector) && matchesPrice(c, f.price) && matchesMinimum(c, f.minimum))
    .sort(SORTERS[f.sort]);
}

/** Sectors present in the list, most companies first. */
export function sectorOptions(companies: readonly UnlistedCompany[]): string[] {
  const counts = new Map<string, number>();
  for (const c of companies) if (c.sector) counts.set(c.sector, (counts.get(c.sector) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
}

const oneOf = <T extends string>(value: string | null, options: ReadonlyArray<{ id: T }>, fallback: T): T =>
  options.some((o) => o.id === value) ? (value as T) : fallback;

export function unlistedFiltersFromParams(p: URLSearchParams): UnlistedFilters {
  return {
    query: (p.get("q") ?? "").slice(0, MAX_QUERY),
    sector: (p.get("sector") ?? "").slice(0, MAX_QUERY),
    price: oneOf(p.get("price"), PRICE_BANDS, "all"),
    minimum: oneOf(p.get("minimum"), MINIMUM_BANDS, "all"),
    sort: oneOf(p.get("sort"), SORTS, "az"),
  };
}

/** Only what differs from the defaults, so a plain list keeps a plain URL. */
export function unlistedFiltersToParams(f: UnlistedFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.query.trim()) p.set("q", f.query.trim());
  if (f.sector) p.set("sector", f.sector);
  if (f.price !== "all") p.set("price", f.price);
  if (f.minimum !== "all") p.set("minimum", f.minimum);
  if (f.sort !== "az") p.set("sort", f.sort);
  return p;
}
