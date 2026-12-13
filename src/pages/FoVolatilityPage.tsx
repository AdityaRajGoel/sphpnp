import { useMemo, useState } from "react";
import { useStackTable } from "@/hooks/use-stack-table";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Loaded, Section } from "@/components/economy/parts";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import Sparkline from "@/components/ui/sparkline";
import StatTile from "@/components/ui/stat-tile";
import { SectionExplainer, Term } from "@/components/ui/term";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { isVolIndex, percentRank, volatilityBoard, volPct, VOL_INDICES, type VolRow } from "@/lib/derivs-data";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

const STALE_MS = 30 * 60_000;
const HISTORY_DAYS = 120;
const SPARK_SESSIONS = 40;
const NO_ROWS: VolRow[] = [];

type Sort = "high" | "low" | "az";
const SORTS: { id: Sort; label: string }[] = [{ id: "high", label: "Most volatile" }, { id: "low", label: "Least volatile" }, { id: "az", label: "A to Z" }];

const FAQ = [
  { q: "What does annualised volatility mean?", a: "It is NSE's estimate of how much a price swings, scaled to a year. A reading of 30% means that, judging by recent daily moves, a typical yearly swing would be about 30% up or down. It describes the size of movement, not its direction." },
  { q: "How does NSE work it out?", a: "Each day's figure blends the previous day's volatility (weight 0.995) with the square of the day's log return (weight 0.005), so it changes slowly. The annual figure is the daily one multiplied by the square root of 365. The higher of the stock's own and its futures' figure is what NSE applies." },
  { q: "Is this the same as India VIX?", a: "No. India VIX is implied by Nifty option prices and looks forward. These figures come from past price moves and cover each F&O stock and index." },
  { q: "Is this investment advice?", a: "No. A high figure means large past moves, which can be gains or losses. The page does not say what to do." },
];

const byDate = (rows: VolRow[]) => rows.reduce<string | null>((m, r) => (m === null || r.trade_date > m ? r.trade_date : m), null);

/** /markets/volatility: NSE's daily volatility estimate for every F&O stock and index. */
export default function FoVolatilityPage() {
  const stackRef = useStackTable();
  const live = !isPrerender();
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState<Sort>("high");
  const q = useQuery({ queryKey: ["fo-volatility", HISTORY_DAYS], queryFn: () => volatilityBoard(HISTORY_DAYS), staleTime: STALE_MS, enabled: live });
  const today = q.data?.today ?? NO_ROWS;
  const date = byDate(today);
  const history = useMemo(() => {
    const m = new Map<string, VolRow[]>();
    for (const r of q.data?.indices ?? NO_ROWS) m.set(r.symbol, [...(m.get(r.symbol) ?? []), r]);
    return m;
  }, [q.data]);
  const stocks = useMemo(() => {
    const needle = term.trim().toUpperCase();
    const list = today.filter((r) => !isVolIndex(r.symbol) && (!needle || r.symbol.includes(needle)));
    return [...list].sort((a, b) => (sort === "az" ? a.symbol.localeCompare(b.symbol) : sort === "high" ? b.annual_vol - a.annual_vol : a.annual_vol - b.annual_vol));
  }, [today, term, sort]);
  const niftySeries = (history.get("NIFTY") ?? []).map((r) => ({ x: r.trade_date, vol: r.annual_vol * 100 }));
  const allVols = useMemo(() => today.filter((r) => !isVolIndex(r.symbol)).map((r) => r.annual_vol), [today]);
  const asOf = date ? shortDate(date) : null;

  return (
    <DataPageShell
      seoTitle="F&O Stock Volatility: Annualised, by Stock and Index"
      seoDescription="NSE's daily and annualised volatility for every F&O stock and index, with a 120-day trend for Nifty and Bank Nifty. See which stocks swing most."
      path="/markets/volatility" title="F&O volatility" crumb="Volatility"
      description="How much each F&O stock and index has been swinging, from NSE's own daily volatility estimate."
      faq={FAQ}
      actions={<DownloadCsv rows={stocks} filename="nse-fo-volatility" columns={[
        { header: "Date", value: (r) => r.trade_date }, { header: "Symbol", value: (r) => r.symbol }, { header: "Close", value: (r) => r.close },
        { header: "Daily volatility %", value: (r) => +(r.daily_vol * 100).toFixed(3) }, { header: "Annualised volatility %", value: (r) => +(r.annual_vol * 100).toFixed(2) },
      ]} />}
    >
      <SectionExplainer className="mb-6"><Term id="annualised-volatility">annualised volatility</Term> is the size of a price's usual swings over a year; a higher number means bigger moves in either direction.</SectionExplainer>
      <Loaded live={live} query={q} empty={today.length === 0} emptyText="Volatility figures appear after the first collection from NSE." height="h-40">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {VOL_INDICES.slice(0, 4).map((s) => {
            const h = history.get(s) ?? [];
            const last = h.at(-1);
            return (
              <StatTile key={s} label={s} value={volPct(last?.annual_vol ?? null)}
                trailing={<Sparkline values={h.slice(-SPARK_SESSIONS).map((r) => r.annual_vol * 100)} label={`${s} annualised volatility, last ${Math.min(h.length, SPARK_SESSIONS)} sessions`} tone="neutral" />} />
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Annualised volatility of the index. Source: NSE F&O volatility file · as of {asOf}.</p>

        <Section id="trend" title="Nifty volatility trend" subtitle="NSE's annualised figure for Nifty 50 on each trading day.">
          <DataCard title="Nifty annualised volatility" measure="Per cent" source="NSE" asOf={asOf}>
            <TrendChart label="Nifty annualised volatility by day" data={niftySeries} series={[{ key: "vol", name: "Nifty" }]}
              formatX={(x) => shortDate(x)} formatY={(v) => `${v.toFixed(0)}%`} domain={["dataMin", "dataMax"]} />
          </DataCard>
        </Section>

        <Section id="stocks" title="F&O stocks" subtitle={`${allVols.length} stocks, the latest day NSE published.`}>
          <div className="mb-3 flex flex-wrap items-end gap-x-5 gap-y-3">
            <div role="group" aria-label="Sort by" className={`${segmentTrack} max-w-full overflow-x-auto`}>
              {SORTS.map((s) => <button key={s.id} type="button" aria-pressed={sort === s.id} onClick={() => setSort(s.id)} className={segmentItem(sort === s.id)}>{s.label}</button>)}
            </div>
            <div className="flex w-full flex-col gap-1 sm:w-56">
              <label htmlFor="vol-search" className="text-xs font-medium text-muted-foreground">Stock symbol</label>
              <Input id="vol-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. RELIANCE" maxLength={20} autoComplete="off" className="h-11 md:h-10" />
            </div>
          </div>
          {stocks.length === 0 ? (
            <p className="rounded-lg bg-card p-6 text-center text-sm text-muted-foreground">No F&O stock matches that search.</p>
          ) : (
            <Card className="max-h-[70vh] overflow-auto p-0 [contain:paint]">
              <table ref={stackRef} className="stack-table data-table w-full min-w-[38rem] text-sm tabular-nums">
                <caption className="sr-only">F&O stocks with daily and annualised volatility</caption>
                <thead className="sticky top-0 z-[2]"><tr>
                  <th scope="col" className="sticky left-0 z-[3] bg-muted px-3 text-left">Stock</th>
                  <th scope="col" className="num bg-muted px-3">Price (₹)</th>
                  <th scope="col" className="num bg-muted px-3">Daily</th>
                  <th scope="col" className="num bg-muted px-3"><Term id="annualised-volatility">Annualised</Term></th>
                  <th scope="col" className="num bg-muted px-3" title="Share of F&O stocks with the same or lower volatility">Rank (0-100)</th>
                </tr></thead>
                <tbody>
                  {stocks.map((r) => (
                    <tr key={r.symbol}>
                      <th scope="row" className="sticky left-0 z-[1] bg-card px-3 text-left font-normal">
                        <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="font-semibold hover:text-secondary hover:underline underline-offset-2">{r.symbol}</Link>
                      </th>
                      <td className="num px-3">{r.close === null ? "—" : r.close.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                      <td className="num px-3">{(r.daily_vol * 100).toFixed(2)}%</td>
                      <td className="num px-3 font-medium">{volPct(r.annual_vol)}</td>
                      <td className="num px-3">{percentRank(r.annual_vol, allVols) ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Source: NSE F&O volatility file · as of {asOf}. The rank is the share of F&O stocks with the same or lower volatility today.</p>
        </Section>
      </Loaded>
      <p className="mt-10 text-xs text-muted-foreground">Information only, not investment advice or a recommendation to buy or sell any security. See also <Link to="/fno" className="underline underline-offset-4 hover:text-secondary">the F&O dashboard</Link> and <Link to="/market-pulse" className="underline underline-offset-4 hover:text-secondary">Market Pulse</Link>.</p>
    </DataPageShell>
  );
}
