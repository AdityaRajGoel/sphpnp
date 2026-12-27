import { useId, useState } from "react";
import TrendChart from "@/components/economy/TrendChart";
import { CHART } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import {
  METRICS, axisText, changeText, figureText, industryOf, monthFigures, monthLabel, monthsLabel, quarterFigures,
  type Indicator, type Metric, type QuarterFigure, type Sector,
} from "@/lib/early-numbers";

const MONTHS_CHARTED = 24;
const QUARTERS_LISTED = 8;
const NO_SALES = new Map<string, number>();

type Props = { symbol: string; name: string; sector: Sector; rows: Indicator[]; sales?: Map<string, number> };

/** One company's published figures: the quarter so far, two years of months, and past quarters beside the sales it went on to report. */
export default function IndicatorPanel({ symbol, name, sector, rows, sales = NO_SALES }: Props) {
  const group = useId();
  // A health insurer has a row of zeros for motor premium.
  const own = sector.metrics.flatMap((metric) => rows.find((r) => r.symbol === symbol && r.metric === metric && r.points.some((p) => p[1] > 0)) ?? []);
  const [chosen, setChosen] = useState<Metric>();
  const indicator = own.find((r) => r.metric === chosen) ?? own[0];
  if (!indicator) return null;
  const { metric } = indicator;
  const quarters = quarterFigures(indicator);
  const [now] = quarters;
  if (!now) return null;
  const all = industryOf(rows, metric);
  const industry = all && quarterFigures(all).find((q) => q.period === now.period && q.months.length === now.months.length);
  const quarterly = METRICS[metric].basis === "quarter";
  const months = monthFigures(indicator).slice(-MONTHS_CHARTED);

  return (
    <div>
      {own.length > 1 && (
        <div role="group" aria-label="Figure" className={`${segmentTrack} mb-3`}>
          {own.map((r) => <Segment key={r.metric} group={group} selected={r.metric === metric} onClick={() => setChosen(r.metric)}>{METRICS[r.metric].label}</Segment>)}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.6fr] [&>*]:min-w-0">
        <SoFar metric={metric} now={now} share={industry && industry.value > 0 ? (now.value / industry.value) * 100 : null} />
        <Card className="p-4 sm:p-5">
          <h3 className="text-sm font-semibold">{METRICS[metric].label} {quarterly ? "by quarter" : "by month"}</h3>
          <div className="mt-3">
            <TrendChart kind="bar" height={200} label={`${METRICS[metric].label} of ${name}`}
              data={months.map((m) => ({ x: m.period, value: m.value }))}
              series={[{ key: "value", name: METRICS[metric].label, color: CHART.primary }]}
              formatX={monthLabel} formatY={(v) => figureText(metric, v)} formatTick={(v) => axisText(metric, v)} />
          </div>
        </Card>
      </div>
      <PastQuarters name={name} metric={metric} quarters={quarters.slice(0, QUARTERS_LISTED)} sales={sector.whole.includes(symbol) ? sales : NO_SALES} />
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">{sector.means}</p>
      <p className="mt-2 text-xs text-muted-foreground">
        Source: <a href={sector.source.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{sector.source.name}</a>. {sector.timing}
      </p>
    </div>
  );
}

function SoFar({ metric, now, share }: { metric: Metric; now: QuarterFigure; share: number | null }) {
  const lines: [string, string][] = [
    ["Same months a year earlier", now.yearAgo === null ? "—" : figureText(metric, now.yearAgo)],
    ["Change", changeText(now.growth)],
    ...(share === null ? [] : [["Share of the industry", `${share.toFixed(1)}%`] as [string, string]]),
  ];
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="text-sm font-semibold">{monthsLabel(now.months)}</h3>
      <p className="mt-2 font-heading text-2xl font-semibold tabular-nums">{figureText(metric, now.value)}</p>
      <p className="mt-1 text-sm text-muted-foreground">{METRICS[metric].explains}</p>
      <dl className="mt-4 divide-y divide-border border-t text-sm">
        {lines.map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}
      </dl>
    </Card>
  );
}

function PastQuarters({ name, metric, quarters, sales }: { name: string; metric: Metric; quarters: QuarterFigure[]; sales: Map<string, number> }) {
  const compared = quarters.some((q) => sales.has(q.period));
  const cell = "whitespace-nowrap px-3 py-2 text-right tabular-nums sm:px-4";
  // Headings may take two lines on a phone, so the change stays on the screen.
  const head = "px-3 py-2.5 text-right align-bottom font-medium max-sm:!whitespace-normal sm:px-4";
  return (
    <Card tabIndex={0} role="region" aria-label={`${METRICS[metric].label} of ${name} by quarter`} className="mt-4 overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">{METRICS[metric].label} by quarter, newest first</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Quarter</th>
            <th scope="col" className={head}>{METRICS[metric].label}</th>
            <th scope="col" className={head}>Change on a year</th>
            {compared && <th scope="col" className={head}>Reported sales, change on a year</th>}
          </tr>
        </thead>
        <tbody>
          {quarters.map((q) => (
            <tr key={q.period} className="border-t">
              <th scope="row" className="px-3 py-2 whitespace-nowrap text-left font-normal sm:px-4">{monthsLabel(q.months, "short")}</th>
              <td className={cell}>{figureText(metric, q.value)}</td>
              <td className={cell}>{changeText(q.growth)}</td>
              {compared && <td className={cell}>{sales.has(q.period) ? changeText(sales.get(q.period) ?? null) : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
