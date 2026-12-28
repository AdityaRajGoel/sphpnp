import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { getShipping, type RouteTraffic, type ShipFigure } from "@/lib/shipping";
import { signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
const ships = (n: number) => n.toFixed(n < 10 ? 1 : 0);
/** A change on a count this small says more about chance than about trade. */
const FEW = 1;
const change = ({ value, yearAgo }: ShipFigure) => (yearAgo === null || yearAgo < FEW ? null : (value / yearAgo - 1) * 100);

const HEAD = "px-2 py-2.5 text-right align-bottom font-medium max-sm:whitespace-normal max-sm:px-1.5";
const CELL = "px-2 py-2 text-right tabular-nums max-sm:px-1.5";

function Routes({ routes, week }: { routes: RouteTraffic[]; week: string }) {
  return (
    <Card className="overflow-hidden p-0 lg:self-start">
      <table className="w-full text-sm">
        <caption className="sr-only">Ships a day by sea route, week to {dayLabel(week)}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Route</th>
            <th scope="col" className={HEAD}>Ships a day</th>
            <th scope="col" className={HEAD}>In a year</th>
            <th scope="col" className={`${HEAD} max-sm:pr-3 sm:pr-4`}>Tankers a day</th>
            <th scope="col" className={`${HEAD} hidden pr-4 sm:table-cell`}>In a year</th>
          </tr>
        </thead>
        <tbody>
          {routes.map((r) => (
            <tr key={r.id} className="border-t">
              <th scope="row" className="px-3 py-2 text-left font-normal sm:px-4">{r.name}<span className="block text-xs text-muted-foreground">{r.joins}</span></th>
              <td className={CELL}>{ships(r.all.value)}</td>
              <td className={CELL}>{signed(change(r.all))}</td>
              <td className={`${CELL} max-sm:pr-3 sm:pr-4`}>{ships(r.tankers.value)}</td>
              <td className={`${CELL} hidden pr-4 sm:table-cell`}>{signed(change(r.tankers))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function RouteChart({ routes }: { routes: RouteTraffic[] }) {
  const [id, setId] = useState(routes[0].id);
  const route = routes.find((r) => r.id === id) ?? routes[0];
  return (
    <Card className="p-4 sm:p-5">
      <label className="flex min-w-0 items-center gap-2 text-sm">
        <span className="text-muted-foreground">Route</span>
        <select value={route.id} onChange={(e) => setId(e.target.value)} className="h-11 min-w-0 rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
          {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </label>
      <p className="mt-3 text-xs text-muted-foreground">Ships a day, weekly average</p>
      <div className="mt-2">
        <TrendChart
          data={route.trend.map((p) => ({ x: p.period, all: p.all, tankers: p.tankers }))}
          series={[{ key: "all", name: "All ships" }, { key: "tankers", name: "Tankers" }]}
          formatX={monthLabel}
          formatY={ships}
          formatTick={(v) => v.toFixed(0)}
          domain={[0, "auto"]}
          label={`Ships a day through ${route.name}, ${dayLabel(route.trend[0].period)} to ${dayLabel(route.trend.at(-1)!.period)}, now ${ships(route.all.value)}`}
          height={260}
        />
      </div>
    </Card>
  );
}

/** How many ships pass the narrow routes that oil and goods depend on. Renders nothing until the figures are stored. */
export default function Shipping() {
  const { data } = useQuery({ queryKey: ["shipping"], queryFn: getShipping, staleTime: DAY });
  if (!data) return null;
  return (
    <section aria-labelledby="shipping" className="mt-12 scroll-mt-28">
      <SectionHeading id="shipping" title="Ships through the main sea routes" subtitle="Oil, gas and goods pass through a few narrow waters. Fewer ships there can mean higher freight and fuel costs." />
      <div className="mt-4 grid gap-5 lg:grid-cols-[1.2fr_1fr] [&>*]:min-w-0">
        <Routes routes={data.routes} week={data.week} />
        <RouteChart routes={data.routes} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Week to {dayLabel(data.week)}, against the same week a year before. Counted from ships' position signals, which some ships switch off. Sources: Kpler; UN Global Platform; <a href="https://portwatch.imf.org" rel="noopener" className="underline underline-offset-4 hover:text-secondary">IMF PortWatch</a>.</p>
    </section>
  );
}
