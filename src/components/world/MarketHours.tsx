import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { INDIA_ZONE, hoursIn, indiaHoursBySeason, localHours, marketStatus, middayBreak, momentLabel, tradingDays, type MarketStatus } from "@/lib/market-hours";
import { deviceTimeZone } from "@/lib/market-region";
import { isPrerender } from "@/lib/prerender";
import type { Market } from "@/lib/market-pages";

const STATUS: Record<MarketStatus["state"], { label: string; next: string }> = {
  open: { label: "Open now", next: "Closes" },
  break: { label: "Midday break", next: "Reopens" },
  closed: { label: "Closed", next: "Opens" },
  holiday: { label: "No trading today", next: "" },
};

/** The time now, ticking each half minute; null in the static HTML, where any time would be wrong. */
function useNow(): number | null {
  const [now, setNow] = useState<number | null>(() => (isPrerender() ? null : Date.now()));
  useEffect(() => {
    if (isPrerender()) return;
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** "Open now · Closes 8:30 pm IST" for the page header. */
export function MarketStatusLine({ hours, quotedAt }: { hours: NonNullable<Market["hours"]>; quotedAt: string | null }) {
  const now = useNow();
  if (now === null) return <>—</>;
  const status = marketStatus(hours, now, quotedAt);
  const { label, next } = STATUS[status.state];
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${status.state === "open" ? "bg-secondary" : "bg-muted-foreground/50"}`} />
        {label}
      </span>
      {next && <span className="font-normal text-muted-foreground">{next} {momentLabel(status.changesAt, now, INDIA_ZONE)} IST</span>}
    </span>
  );
}

/** When the exchange trades: its own time, India's, and the reader's if that is neither. */
export default function MarketHours({ hours }: { hours: NonNullable<Market["hours"]> }) {
  const now = useNow();
  const year = new Date().getUTCFullYear();
  const india = indiaHoursBySeason(hours, year);
  const zone = now === null ? undefined : deviceTimeZone();
  const at = now ?? Date.UTC(year, 0, 15, 12);
  const mine = zone ? hoursIn(hours, at, zone) : null;
  const local = localHours(hours, at);
  const rest = middayBreak(hours);
  const rows: [string, string][] = [
    ["Trading days", tradingDays(hours)],
    [`In ${hours.city}`, local],
    ["In India (IST)", india.january === india.july ? india.january : `${india.january} in January, ${india.july} in July`],
    ...(mine && mine !== local && mine !== hoursIn(hours, at, INDIA_ZONE) ? [["Your time", mine] as [string, string]] : []),
    ...(rest ? [["Midday break", `${rest}, local time`] as [string, string]] : []),
    ...(hours.friday ? [["Fridays", fridayText(hours.friday)] as [string, string]] : []),
  ];
  return (
    <Card className="overflow-hidden p-0">
      <dl className="text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-0.5 border-t px-4 py-2.5 first:border-t-0 sm:px-5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground sm:px-5">Regular session only. Public holidays and half days are not listed here.</p>
    </Card>
  );
}

function fridayText(sessions: [string, string][]): string {
  return sessions.map(([open, close]) => `${open} to ${close}`).join(" and ") + ", local time";
}
