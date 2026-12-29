import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, SectionHeading, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { useStackTable } from "@/hooks/use-stack-table";
import { monthTicks } from "@/lib/index-performance";
import { MARKETS, marketHref, type Market } from "@/lib/market-pages";
import { currentRate, getInterestRates, plain, signed, type RatePoint } from "@/lib/world-instruments";
import { percentTick } from "@/lib/format-market";
import { getPolicyRates, policyDay, policyPercent, policyRates } from "@/lib/policy-rates";

const DAY = 24 * 60 * 60_000;
const monthLabel = (iso: string) => new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const yearsBack = (years: number) => `${new Date().getUTCFullYear() - years}-01-01`;
const seriesOf = (points: RatePoint[] | undefined, series: string) => (points ?? []).filter((p) => p.series === series);
const INDIA = "IND";
const RATE_CREDIT = "Monthly averages from the OECD, Key Short-Term Economic Indicators, CC BY 4.0.";

/** What a country's government pays to borrow for ten years, and what banks pay overnight, beside India's. */
export function CountryRates({ market }: { market: Market }) {
  const code = market.worldBank;
  const { data } = useQuery({ queryKey: ["interest-rates", code], queryFn: () => getInterestRates([code!, INDIA], yearsBack(10)), enabled: !!code, staleTime: DAY });
  const { data: policy } = useQuery({ queryKey: ["policy-rates", code], queryFn: () => getPolicyRates([code!, INDIA]), enabled: !!code, staleTime: DAY });
  const place = market.slug === "europe" ? "Euro area" : market.label;
  const kinds = [{ key: "OECD10Y", label: "Ten-year government bond yield" }, { key: "OECDON", label: "Overnight rate between banks" }];
  const monthly = kinds.flatMap((k) => {
    const own = currentRate(data ?? [], `${k.key}:${code}`);
    return own ? [{ ...k, own: own.value, date: monthLabel(own.period), india: currentRate(data ?? [], `${k.key}:${INDIA}`)?.value, indiaDate: null as string | null }] : [];
  });
  const set = policyRates(policy ?? []);
  const [ownSet, indiaSet] = [code, INDIA].map((c) => set.find((r) => r.code === c));
  const rows = [...monthly, ...(ownSet ? [{ key: "BISPOL", label: "Central bank policy rate", own: ownSet.rate, date: policyDay(ownSet.date), india: indiaSet?.rate, indiaDate: indiaSet && indiaSet.date !== ownSet.date ? policyDay(indiaSet.date) : null }] : [])];
  const chart = useMemo(() => {
    const own = new Map(seriesOf(data, `OECD10Y:${code}`).map((p) => [p.period, p.value]));
    const india = new Map(seriesOf(data, `OECD10Y:${INDIA}`).map((p) => [p.period, p.value]));
    return [...new Set([...own.keys(), ...india.keys()])].sort().filter((m) => own.size > 0 && m >= [...own.keys()][0]).map((period) => ({ period, own: own.get(period) ?? null, india: india.get(period) ?? null }));
  }, [data, code]);
  if (rows.length === 0) return null;
  const lines = [{ key: "own", name: place, color: CHART.primary, dash: undefined }, { key: "india", name: "India", color: CHART.accent, dash: "5 4" }];
  return (
    <section aria-labelledby="rates" className="mt-12 scroll-mt-28">
      <SectionHeading id="rates" title="Interest rates beside India's" subtitle="Money tends to move towards higher rates, and a currency often moves with the gap." />
      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
        <Card className="overflow-hidden p-0 lg:self-start">
          <table className="w-full text-sm">
            <caption className="sr-only">Interest rates in {place} and India</caption>
            <thead className="bg-muted/40 text-muted-foreground"><tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Rate</th><th scope="col" className="px-2 py-2.5 text-right font-medium">{place}</th><th scope="col" className="px-4 py-2.5 text-right font-medium">India</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t">
                  <th scope="row" className="px-4 py-2 text-left font-normal">{r.label}<span className="block text-xs text-muted-foreground">{r.date}</span></th>
                  <td className="px-2 py-2 text-right font-medium tabular-nums">{r.key === "BISPOL" ? policyPercent(r.own) : plain(r.own, "%", 2)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{r.key === "BISPOL" ? policyPercent(r.india) : plain(r.india, "%", 2)}{r.indiaDate && <span className="block text-xs text-muted-foreground">{r.indiaDate}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        {chart.length > 12 && (
          <Card className="p-4 sm:p-5">
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-label="Lines on the chart">
              {lines.map((l) => <li key={l.key} className="inline-flex items-center gap-1.5"><svg width="20" height="4" aria-hidden="true"><line x1="0" y1="2" x2="20" y2="2" stroke={l.color} strokeWidth="2" strokeDasharray={l.dash} /></svg>{`${l.name}, ten-year yield`}</li>)}
            </ul>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="period" ticks={monthTicks(chart.map((d) => d.period))} tick={axisTick} tickFormatter={monthLabel} tickLine={false} axisLine={false} />
                  <YAxis tick={axisTick} tickFormatter={percentTick} width={40} tickLine={false} axisLine={false} />
                  <Tooltip {...tooltipStyle} labelFormatter={monthLabel} formatter={(v: number, name: string) => [plain(v, "%", 2), name]} />
                  {lines.map((l) => <Line key={l.key} dataKey={l.key} name={l.name} type="monotone" stroke={l.color} strokeDasharray={l.dash} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />)}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
      </div>
      {monthly.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{RATE_CREDIT}</p>}
      {ownSet && <p className="mt-1 text-xs text-muted-foreground">Policy rates from the Bank for International Settlements (BIS), central bank policy rates. India's rate is from the Reserve Bank of India.</p>}
    </section>
  );
}

const COUNTRIES = [{ code: INDIA, label: "India", href: "/economy/rates" }, ...MARKETS.flatMap((m) => (m.worldBank ? [{ code: m.worldBank, label: m.slug === "europe" ? "Euro area" : m.label, href: marketHref(m.slug) }] : []))];

/** Ten-year government bond yields around the world, highest first. */
export function WorldYields() {
  const stackRef = useStackTable();
  const { data } = useQuery({ queryKey: ["interest-rates", "world"], queryFn: () => getInterestRates(COUNTRIES.map((c) => c.code), yearsBack(2)), staleTime: DAY });
  const rows = COUNTRIES.flatMap((c) => {
    const latest = currentRate(data ?? [], `OECD10Y:${c.code}`);
    if (!latest) return [];
    const yearAgo = seriesOf(data, latest.series).find((p) => p.period === `${Number(latest.period.slice(0, 4)) - 1}${latest.period.slice(4)}`);
    return [{ ...c, latest, change: yearAgo ? latest.value - yearAgo.value : null, overnight: currentRate(data ?? [], `OECDON:${c.code}`) }];
  }).sort((a, b) => b.latest.value - a.latest.value);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="world-yields" className="mt-12 scroll-mt-28">
      <SectionHeading id="world-yields" title="Ten-year yields around the world" subtitle="What each government pays to borrow for ten years, highest first." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={stackRef} className="stack-table w-full text-sm">
          <caption className="sr-only">Ten-year government bond yields by country</caption>
          <thead className="bg-muted/40 text-muted-foreground"><tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Country</th><th scope="col" className="px-3 py-2.5 text-right font-medium">10-year yield</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Change in a year</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Overnight rate</th><th scope="col" className="px-4 py-2.5 text-right font-medium">Month</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-t hover:bg-muted/30">
                <td className="px-4 py-2"><Link to={r.href} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{r.label}</Link></td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{plain(r.latest.value, "%", 2)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{signed(r.change, " pts", 2)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{plain(r.overnight?.value, "%", 2)}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right text-muted-foreground">{monthLabel(r.latest.period)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">{RATE_CREDIT}</p>
    </section>
  );
}
