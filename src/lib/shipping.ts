import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import { SHIPPING_ROUTES, SHIPPING_SOURCE, shipSeries } from "../../supabase/functions/_shared/shipping";

/** Ships through the world's narrow sea routes (written by sync-world's reports step), and what the page says about them. */
export type ShipPoint = { series: string; period: string; value: number };
/** Ships a day in one week, and in the same week a year earlier. */
export type ShipFigure = { value: number; yearAgo: number | null };
export type RouteTraffic = { id: string; name: string; joins: string; all: ShipFigure; tankers: ShipFigure; trend: { period: string; all: number; tankers: number }[] };
/** `week` is the Sunday that ends the newest week. */
export type Shipping = { week: string; routes: RouteTraffic[] };

const ROUTE_TEXT: Record<(typeof SHIPPING_ROUTES)[number]["id"], { name: string; joins: string }> = {
  hormuz: { name: "Strait of Hormuz", joins: "Persian Gulf to the Arabian Sea" },
  "bab-el-mandeb": { name: "Bab el-Mandeb", joins: "Gulf of Aden to the Red Sea" },
  suez: { name: "Suez Canal", joins: "Red Sea to the Mediterranean" },
  "good-hope": { name: "Cape of Good Hope", joins: "Round Africa, in place of Suez" },
  malacca: { name: "Strait of Malacca", joins: "Indian Ocean to the South China Sea" },
  panama: { name: "Panama Canal", joins: "Atlantic to the Pacific" },
  bosporus: { name: "Bosporus", joins: "Black Sea to the Mediterranean" },
};

/** The same week of the year before: 52 weeks back, so it too ends on a Sunday. */
const yearBefore = (week: string) => new Date(Date.parse(`${week}T00:00:00Z`) - 364 * 86_400_000).toISOString().slice(0, 10);

export function shippingFacts(points: ShipPoint[]): Shipping | null {
  const week = points.reduce((newest, p) => (p.period > newest ? p.period : newest), "");
  if (!week) return null;
  const at = new Map(points.map((p) => [`${p.series}|${p.period}`, p.value]));
  const weeks = [...new Set(points.map((p) => p.period))].sort();
  const routes = SHIPPING_ROUTES.flatMap(({ id }): RouteTraffic[] => {
    const read = (kind: "all" | "tankers", period: string) => at.get(`${shipSeries(id, kind)}|${period}`) ?? null;
    const [all, tankers] = [read("all", week), read("tankers", week)];
    if (all === null || tankers === null) return [];
    const trend = weeks.flatMap((period) => {
      const [a, t] = [read("all", period), read("tankers", period)];
      return a === null || t === null ? [] : [{ period, all: a, tankers: t }];
    });
    return [{ id, ...ROUTE_TEXT[id], all: { value: all, yearAgo: read("all", yearBefore(week)) }, tankers: { value: tankers, yearAgo: read("tankers", yearBefore(week)) }, trend }];
  });
  return routes.length > 0 ? { week, routes } : null;
}

export async function getShipping(): Promise<Shipping | null> {
  const points = await allPages<ShipPoint>((from, to) =>
    (supabase.from("macro_monthly" as never) as ReturnType<typeof supabase.from>)
      .select("series,period,value").eq("source", SHIPPING_SOURCE).order("series").order("period").range(from, to) as unknown as PromiseLike<{ data: ShipPoint[] | null; error: { message: string } | null }>);
  return shippingFacts(points.map((p) => ({ ...p, value: Number(p.value) })));
}
