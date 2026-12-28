/**
 * Ships a day through the sea routes that matter to trade, as weekly averages in our monthly table.
 * Source: IMF PortWatch, which counts them from the ships' own position signals and updates on Tuesdays.
 *
 * Off until the IMF agrees in writing: its terms let anyone quote the data with credit, but ask a
 * business to write to copyright@imf.org first. SHIPPING_FEED=on in functions.env switches it on.
 */
import type { MonthlyRate } from "./world-reports.ts";

const PORTWATCH = "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query";
export const SHIPPING_SOURCE = "portwatch";
const DAY_MS = 86_400_000;
const WEEK_DAYS = 7;

/** The routes shown, in the page's order. A row is filed by the name it carries, never by its number alone. */
export const SHIPPING_ROUTES = [
  { id: "hormuz", port: "chokepoint6", named: /hormuz/i },
  { id: "bab-el-mandeb", port: "chokepoint4", named: /mandeb/i },
  { id: "suez", port: "chokepoint1", named: /suez/i },
  { id: "good-hope", port: "chokepoint7", named: /good hope/i },
  { id: "malacca", port: "chokepoint5", named: /malacca/i },
  { id: "panama", port: "chokepoint2", named: /panama/i },
  { id: "bosporus", port: "chokepoint3", named: /bosp(h)?orus/i },
] as const;

export type ShipKind = "all" | "tankers";
export const shipSeries = (route: string, kind: ShipKind) => `SHIPS:${route}:${kind}`;

export function shippingUrl(since: string): string {
  const ports = SHIPPING_ROUTES.map((r) => `'${r.port}'`).join(",");
  return `${PORTWATCH}?${new URLSearchParams({
    where: `portid IN (${ports}) AND date >= DATE '${since}'`,
    outFields: "date,portname,n_total,n_tanker",
    orderByFields: "date",
    maxRecordCountFactor: "5",
    f: "json",
  })}`;
}

type Day = { date: string; portname: string; n_total: number; n_tanker: number };
type Answer = { error?: { code?: number; message?: string }; exceededTransferLimit?: boolean; features?: { attributes?: Partial<Record<keyof Day, unknown>> }[] };

/** Its days come as "2026-12-20", or as milliseconds from the older kind of date column. */
const isoDay = (date: unknown) => (typeof date === "number" ? new Date(date).toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}/.exec(String(date))?.[0] ?? null);

/** The Sunday that ends a day's week. */
function weekEnd(day: string): string {
  const at = new Date(`${day}T00:00:00Z`);
  return new Date(at.getTime() + ((WEEK_DAYS - at.getUTCDay()) % WEEK_DAYS) * DAY_MS).toISOString().slice(0, 10);
}

const average = (values: number[]) => Number((values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(1));

/** Ships and tankers a day, averaged over each whole week (Monday to Sunday). A week with a day missing is left out. */
export function parseShipping(json: unknown): MonthlyRate[] {
  const answer = json as Answer | null;
  // It answers "too many requests" with a 200 and the error in the body.
  if (answer?.error) throw new Error(`PortWatch ${answer.error.code ?? ""}: ${answer.error.message ?? "error"}`);
  if (answer?.exceededTransferLimit) throw new Error("PortWatch cut the answer short");
  const weeks = new Map<string, Map<string, { all: number; tankers: number }>>();
  for (const { attributes: a } of Array.isArray(answer?.features) ? answer.features : []) {
    const route = SHIPPING_ROUTES.find((r) => r.named.test(String(a?.portname)));
    const day = isoDay(a?.date);
    if (!route || !day || typeof a?.n_total !== "number" || typeof a.n_tanker !== "number") continue;
    const key = `${route.id}|${weekEnd(day)}`;
    weeks.set(key, new Map(weeks.get(key)).set(day, { all: a.n_total, tankers: a.n_tanker }));
  }
  return [...weeks].filter(([, days]) => days.size === WEEK_DAYS).flatMap(([key, days]) => {
    const [route, period] = key.split("|");
    return (["all", "tankers"] as const).map((kind) => ({ series: shipSeries(route, kind), period, value: average([...days.values()].map((d) => d[kind])) }));
  });
}
