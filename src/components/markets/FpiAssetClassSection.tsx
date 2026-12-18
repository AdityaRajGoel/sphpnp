import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CHART, SectionHeading, axisTick, tooltipStyle } from "./chart-kit";
import { FPI_CLASSES, fpiClassSeries, loadFpiMonthly, monthLabel, monthTick, signedCrore, type FpiClassKey } from "@/lib/monthly-datasets";
import { AutoTerm } from "@/components/ui/term";

const TABLE_MONTHS = 12;
const crTick = (v: number) => `${(v / 1000).toLocaleString("en-IN", { maximumFractionDigits: 0 })}K`;

/**
 * NSDL's monthly FPI net investment by asset class (equity, debt, hybrid, mutual
 * funds, AIFs), from its calendar-year report. One series colour: a bar below
 * the line is net selling. The running month is marked as part-month. Hidden
 * until the first load.
 */
export default function FpiAssetClassSection() {
  const [cls, setCls] = useState<FpiClassKey>("equity");
  const { data, isLoading, isError } = useQuery({ queryKey: ["fpi-monthly"], queryFn: loadFpiMonthly, staleTime: 6 * 60 * 60_000 });
  if (isLoading) return <Skeleton className="mt-10 h-80 w-full" />;
  if (isError || !data?.length) return null;

  const series = fpiClassSeries(data, cls);
  const label = FPI_CLASSES.find((c) => c.key === cls)!.label;
  const last = data[data.length - 1];
  const recent = [...data].reverse().slice(0, TABLE_MONTHS);

  return (
    <section aria-labelledby="fpi-asset" className="mt-10">
      <SectionHeading id="fpi-asset" title="FPI by asset class (monthly)" subtitle={`Net investment by foreign portfolio investors, ₹ crore, NSDL. Latest ${monthLabel(last.month)}${last.partial ? " (month so far)" : ""}.`}>
        <div role="group" aria-label="Asset class" className={`${segmentTrack} max-w-full overflow-x-auto`}>
          {FPI_CLASSES.map((c) => (
            <button key={c.key} type="button" aria-pressed={cls === c.key} className={segmentItem(cls === c.key)} onClick={() => setCls(c.key)}>{c.label}</button>
          ))}
        </div>
      </SectionHeading>
      <Card className="mt-4 min-w-0 p-4">
        <h3 className="font-semibold">{label}: net investment by month</h3>
        <p className="mb-3 text-xs text-muted-foreground">Above the line is net buying, below it net selling.{cls === "debt" ? " General limit, VRR and FAR routes together." : ""}{cls === "mf" ? " FPI money placed in mutual fund schemes." : ""}</p>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={false} minTickGap={20} tickFormatter={monthTick} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={crTick} />
            <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: unknown) => [typeof v === "number" ? signedCrore(v) : "—", label]} />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <Bar dataKey="net_cr" name={label} fill={CHART.primary} maxBarSize={22} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
        <div tabIndex={0} className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-xs">
            <caption className="sr-only">Monthly FPI net investment by asset class, ₹ crore</caption>
            <thead>
              <tr className="border-b text-muted-foreground">
                <th scope="col" className="py-1.5 text-left font-medium">Month</th>
                {FPI_CLASSES.map((c) => <th key={c.key} scope="col" className="py-1.5 text-right font-medium"><AutoTerm>{c.label}</AutoTerm></th>)}
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.month} className="border-b last:border-0">
                  <th scope="row" className="py-1.5 text-left font-normal">{monthLabel(r.month)}{r.partial ? " *" : ""}</th>
                  {FPI_CLASSES.map((c) => {
                    const v = c.pick(r);
                    return <td key={c.key} className="py-1.5 text-right tabular-nums">{v === null ? "—" : signedCrore(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Source: NSDL FPI monthly net investments. * Month still running, figures to the previous trading day.</p>
      </Card>
    </section>
  );
}
