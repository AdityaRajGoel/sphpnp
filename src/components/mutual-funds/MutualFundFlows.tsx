import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CHART, SectionHeading, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import {
  MF_GROUPS, aumMix, categoriesOfMonth, lakhCrore, loadMfCategories, loadMfTotals, loadSip, monthLabel, monthTick, netFlowByMonth, signedCrore,
  type MfGroupName,
} from "@/lib/monthly-datasets";
import { AutoTerm } from "@/components/ui/term";
import { thousandsTick, withMinus } from "@/lib/format-market";

const STALE_MS = 6 * 60 * 60_000;
const GROUP_NOTE: Partial<Record<MfGroupName, string>> = {
  Passive: "Index funds and ETFs, gold and silver ETFs included.",
  Other: "Overseas fund of funds.",
  Solution: "Retirement, children's and life-cycle funds.",
};
const crTick = (v: number) => (Math.abs(v) >= 1000 ? thousandsTick(v) : withMinus(String(v)));

/**
 * Monthly industry flows from AMFI's monthly report and SIP page: net flows by
 * category group, SIP contributions, and where the assets sit. One series colour
 * throughout - a bar's direction is its sign, not a verdict. Hidden until the
 * first month has been loaded.
 */
export default function MutualFundFlows() {
  const [group, setGroup] = useState<MfGroupName>("Equity");
  const cats = useQuery({ queryKey: ["amfi-categories"], queryFn: loadMfCategories, staleTime: STALE_MS });
  const totals = useQuery({ queryKey: ["amfi-totals"], queryFn: loadMfTotals, staleTime: STALE_MS });
  const sip = useQuery({ queryKey: ["amfi-sip"], queryFn: loadSip, staleTime: STALE_MS });

  const rows = useMemo(() => cats.data ?? [], [cats.data]);
  const latest = rows.length ? rows[rows.length - 1].month : null;
  const flows = useMemo(() => netFlowByMonth(rows, group), [rows, group]);
  const mix = useMemo(() => (latest ? aumMix(rows, latest) : []), [rows, latest]);
  const categories = useMemo(() => (latest ? categoriesOfMonth(rows, latest, group) : []), [rows, latest, group]);
  const present = useMemo(() => MF_GROUPS.filter((g) => rows.some((r) => r.grp === g)), [rows]);
  const sipSeries = (sip.data ?? []).filter((r) => r.contribution_cr !== null);
  const sipLatest = sipSeries[sipSeries.length - 1];
  const grand = (totals.data ?? []).filter((t) => t.category === "Grand Total").pop();
  const latestFlow = flows[flows.length - 1];

  if (cats.isLoading) return <Skeleton className="mt-12 h-96 w-full" />;
  if (cats.isError || !latest) return null;

  return (
    <section aria-labelledby="mf-flows" className="mt-12">
      <SectionHeading id="mf-flows" title="Mutual fund flows" subtitle={`Monthly industry data from AMFI, latest ${monthLabel(latest)}. Net flow is money in less money out; below the line is net outflow.`}>
        <div role="group" aria-label="Category group" className={`${segmentTrack} max-w-full overflow-x-auto`}>
          {present.map((g) => (
            <button key={g} type="button" aria-pressed={group === g} className={segmentItem(group === g)} onClick={() => setGroup(g)}>{g}</button>
          ))}
        </div>
      </SectionHeading>

      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { k: `${group} net flow, ${monthLabel(latest)}`, v: latestFlow ? signedCrore(latestFlow.net_cr) : "—" },
          { k: "SIP contribution", v: sipLatest ? `₹${sipLatest.contribution_cr!.toLocaleString("en-IN")} Cr` : "—", sub: sipLatest ? monthLabel(sipLatest.month) : undefined },
          { k: "Industry assets (AUM)", v: grand?.aum_cr ? lakhCrore(grand.aum_cr) : "—", sub: grand ? monthLabel(grand.month) : undefined },
          { k: "Folios", v: grand?.folios ? `${(grand.folios / 10_000_000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} crore` : "—", sub: grand ? monthLabel(grand.month) : undefined },
        ].map(({ k, v, sub }) => (
          <Card key={k} className="p-4">
            <dt className="text-xs text-muted-foreground"><AutoTerm>{k}</AutoTerm></dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{v}</dd>
            {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
          </Card>
        ))}
      </dl>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-4">
          <h3 className="font-semibold">{group} funds: net flow by month</h3>
          <p className="mb-3 text-xs text-muted-foreground">₹ crore, last {flows.length} months. {GROUP_NOTE[group] ?? "Sum of the open-ended categories in this group."}</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={flows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={false} minTickGap={20} tickFormatter={monthTick} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={crTick} />
              <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: unknown) => [typeof v === "number" ? signedCrore(v) : "—", "Net flow"]} />
              <ReferenceLine y={0} stroke={CHART.axis} />
              <Bar dataKey="net_cr" name="Net flow" fill={CHART.primary} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="min-w-0 p-4">
          <h3 className="font-semibold">SIP contribution by month</h3>
          <p className="mb-3 text-xs text-muted-foreground">₹ crore collected through SIPs, AMFI. Contributions are gross: they are not the same as net flows.</p>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={sipSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={CHART.grid} vertical={false} />
              <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={false} minTickGap={20} tickFormatter={monthTick} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} domain={["auto", "auto"]} tickFormatter={crTick} />
              <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: unknown) => [typeof v === "number" ? `₹${v.toLocaleString("en-IN")} Cr` : "—", "SIP contribution"]} />
              <Line type="monotone" dataKey="contribution_cr" stroke={CHART.primary} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card className="min-w-0 p-4 lg:self-start">
          <h3 className="font-semibold">Where the assets sit</h3>
          <p className="mb-3 text-xs text-muted-foreground">Open-ended schemes, month-end {monthLabel(latest)}.</p>
          <ul className="space-y-2.5">
            {mix.map((g) => (
              <li key={g.grp}>
                <div className="flex justify-between text-sm">
                  <span>{g.grp}</span>
                  <span className="tabular-nums text-muted-foreground">{lakhCrore(g.aum_cr)} · {(g.share * 100).toFixed(1)}%</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-muted" role="img" aria-label={`${g.grp} ${(g.share * 100).toFixed(1)} percent of assets`}>
                  <div className="h-2 rounded-full" style={{ width: `${Math.max(1, g.share * 100)}%`, background: CHART.primary }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="min-w-0 p-4">
          <h3 className="font-semibold">{group} categories, {monthLabel(latest)}</h3>
          <div tabIndex={0} className="mt-2 overflow-x-auto">
            <table className="w-full text-xs sm:min-w-[420px]">
              <caption className="sr-only">Net flow and assets by {group} category</caption>
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th scope="col" className="py-1.5 text-left font-medium">Category</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Net flow</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Assets</th>
                  <th scope="col" className="hidden py-1.5 text-right font-medium sm:table-cell">Schemes</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((r) => (
                  <tr key={`${r.section}|${r.category}`} className="border-b last:border-0">
                    <th scope="row" className="py-1.5 text-left font-normal"><AutoTerm>{r.category}</AutoTerm></th>
                    <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">{r.net_cr === null ? "—" : signedCrore(r.net_cr)}</td>
                    <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">{r.aum_cr === null ? "—" : lakhCrore(r.aum_cr)}</td>
                    <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">{r.schemes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Source: AMFI monthly report (portal.amfiindia.com) and AMFI SIP data (amfiindia.com/mutual-fund). Published around the 8th to 10th for the month before.
        Categories were renamed in October 2025; groups here follow AMFI's headings so months compare.
      </p>
    </section>
  );
}
