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
import { Button } from "@/components/ui/button";
import { SectionExplainer, Term } from "@/components/ui/term";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { CAPS, CAP_NOTE, CASH_NOTE, SEGMENTS, Segmented } from "@/components/markets/MoverFilters";
import { deliveryBoard, deliveryHistory, deliveryUniverse, latestEodDate, type DeliveryRow } from "@/lib/derivs-data";
import { inScope, type MoverScope } from "@/lib/home-movers";
import { MOVERS_QUERY } from "@/lib/movers-universe";
import { foSymbols, shareCount, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

const STALE_MS = 15 * 60_000;
/** A stock must trade at least ₹5 crore in the day to make the delivery ranking: below that, a few trades swing the percentage. */
const MIN_TURNOVER_LACS = 500;
const LACS_PER_CRORE = 100;
const AVERAGE_WINDOW = 20;
const TOP_ROWS = 50;
const SYMBOL_PATTERN = /^[A-Z0-9&-]{1,20}$/;

const FAQ = [
  { q: "What is delivery percentage?", a: "The share of a day's traded quantity that was taken into demat accounts instead of being bought and sold within the same day. If 10 lakh shares trade and 4 lakh are delivered, delivery is 40%." },
  { q: "Does high delivery mean the price will rise?", a: "No. Delivery describes how the day's trades were settled. It carries no direction: shares can be delivered by buyers or sold out of holdings. Compare a stock with its own usual level, not with other stocks." },
  { q: "Why are small stocks left out of the delivery ranking?", a: "A stock that trades a few lakh rupees can show 90% delivery from a handful of trades. The ranking lists only stocks that traded at least ₹5 crore that day. Look any stock up below to see its own history." },
  { q: "Where does the data come from?", a: "NSE's daily security-wise bhavcopy, which carries delivery quantity and percentage for every equity-board security. It is published each evening." },
];

const money = (lacs: number | null) => (lacs === null ? "—" : (lacs / LACS_PER_CRORE).toLocaleString("en-IN", { maximumFractionDigits: 1 }));
const price = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}%`);
const csvColumns = [
  { header: "Date", value: (r: DeliveryRow) => r.trade_date }, { header: "Symbol", value: (r: DeliveryRow) => r.symbol }, { header: "Close", value: (r: DeliveryRow) => r.close },
  { header: "Volume", value: (r: DeliveryRow) => r.volume }, { header: "Turnover (Rs lakh)", value: (r: DeliveryRow) => r.turnover_lacs }, { header: "Delivery qty", value: (r: DeliveryRow) => r.deliv_qty },
  { header: "Delivery %", value: (r: DeliveryRow) => r.deliv_pct },
];

function Board({ rows, caption }: { rows: DeliveryRow[]; caption: string }) {
  const stackRef = useStackTable();
  return (
    <Card className="max-h-[60vh] overflow-auto p-0 [contain:paint]">
      <table ref={stackRef} className="stack-table data-table w-full min-w-[34rem] text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-[2]"><tr>
          <th scope="col" className="sticky left-0 z-[3] bg-muted px-3 text-left">Stock</th>
          <th scope="col" className="num bg-muted px-3">Price (₹)</th>
          <th scope="col" className="num bg-muted px-3">Traded (₹ cr)</th>
          <th scope="col" className="num bg-muted px-3">Shares traded</th>
          <th scope="col" className="num bg-muted px-3"><Term id="delivery-pct">Delivery</Term></th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol}>
              <th scope="row" className="sticky left-0 z-[1] bg-card px-3 text-left font-normal">
                <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="font-semibold hover:text-secondary hover:underline underline-offset-2">{r.symbol}</Link>
              </th>
              <td className="num px-3">{price(r.close)}</td>
              <td className="num px-3">{money(r.turnover_lacs)}</td>
              <td className="num px-3">{shareCount(r.volume)}</td>
              <td className="num px-3 font-medium">{pct(r.deliv_pct)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Lookup({ live }: { live: boolean }) {
  const [draft, setDraft] = useState("");
  const [symbol, setSymbol] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["delivery-history", symbol], queryFn: () => deliveryHistory(symbol!), enabled: live && symbol !== null, staleTime: STALE_MS });
  const rows = useMemo(() => (q.data ?? []).filter((r) => r.deliv_pct !== null), [q.data]);
  const latest = rows.at(-1);
  const recent = rows.slice(-AVERAGE_WINDOW);
  const average = recent.length ? recent.reduce((s, r) => s + (r.deliv_pct ?? 0), 0) / recent.length : null;
  const valid = SYMBOL_PATTERN.test(draft.trim().toUpperCase());
  return (
    <Section id="lookup" title="One stock's delivery history" subtitle="Type an NSE symbol to see its delivery percentage over the last three months.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (valid) setSymbol(draft.trim().toUpperCase()); }}>
        <div className="flex w-full flex-col gap-1 sm:w-64">
          <label htmlFor="deliv-symbol" className="text-xs font-medium text-muted-foreground">NSE symbol</label>
          <Input id="deliv-symbol" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="e.g. TCS" maxLength={20} autoComplete="off" className="h-11 md:h-10" />
        </div>
        <Button type="submit" disabled={!valid} className="h-11 md:h-10">Show history</Button>
      </form>
      <div className="mt-4" aria-live="polite">
        {symbol === null ? null : (
          <Loaded live={live} query={q} empty={rows.length === 0} emptyText={`No delivery figures for ${symbol}. Check the symbol; stocks on the T group or SME board may have none.`} height="h-56">
            <DataCard title={`${symbol} delivery %`} measure={latest ? `Latest ${pct(latest.deliv_pct)}; average of the last ${recent.length} sessions ${pct(average)}` : undefined} source="NSE bhavcopy" asOf={latest ? shortDate(latest.trade_date) : null}>
              <TrendChart label={`${symbol} delivery percentage by day`} data={rows.map((r) => ({ x: r.trade_date, d: r.deliv_pct }))} series={[{ key: "d", name: "Delivery %" }]}
                formatX={(x) => shortDate(x)} formatY={(v) => `${v.toFixed(0)}%`} domain={[0, 100]} />
            </DataCard>
          </Loaded>
        )}
      </div>
    </Section>
  );
}

/** The top 50 inside a segment and size filter; null until what it ranks from has loaded. Nothing loads while no filter is set. */
function useScopedBoard(date: string | null, scope: MoverScope, view: "active" | "delivery") {
  const on = scope.segment !== "all" || scope.cap !== "all";
  const all = useQuery({ queryKey: ["delivery-universe", date], queryFn: () => deliveryUniverse(date!, MIN_TURNOVER_LACS), staleTime: STALE_MS, enabled: on && date !== null });
  const fno = useQuery({ queryKey: ["fo-symbols"], queryFn: foSymbols, staleTime: 24 * 60 * 60_000, retry: 1, enabled: scope.segment !== "all" });
  const sizes = useQuery({ ...MOVERS_QUERY, enabled: scope.cap !== "all" });
  const needed = [all, ...(scope.segment !== "all" ? [fno] : []), ...(scope.cap !== "all" ? [sizes] : [])];
  const rows = useMemo(() => {
    if (!all.data || (scope.segment !== "all" && !fno.data) || (scope.cap !== "all" && !sizes.data)) return null;
    const inside = inScope(all.data, sizes.data?.caps ?? new Map(), fno.data ?? new Set<string>(), scope);
    const ranked = view === "active" ? inside : inside.filter((r) => r.deliv_pct !== null).sort((a, b) => b.deliv_pct! - a.deliv_pct!);
    return ranked.slice(0, TOP_ROWS);
  }, [all.data, fno.data, sizes.data, scope, view]);
  return { on, rows, query: needed.find((q) => q.isError) ?? needed.find((q) => !q.data) ?? all };
}

/** /markets/delivery: the day's most traded stocks and highest delivery percentages, and any stock's delivery history. */
export default function DeliveryPage() {
  const live = !isPrerender();
  const [view, setView] = useState<"active" | "delivery">("active");
  const dateQ = useQuery({ queryKey: ["eod-latest-date"], queryFn: latestEodDate, staleTime: STALE_MS, enabled: live });
  const date = dateQ.data ?? null;
  const q = useQuery({ queryKey: ["delivery-board", date], queryFn: () => deliveryBoard(date!, MIN_TURNOVER_LACS), staleTime: STALE_MS, enabled: live && date !== null });
  const [scope, setScope] = useState<MoverScope>({ segment: "all", cap: "all" });
  const scoped = useScopedBoard(date, scope, view);
  const rows = scoped.on ? scoped.rows ?? [] : view === "active" ? q.data?.active ?? [] : q.data?.delivery ?? [];
  const asOf = date ? shortDate(date) : null;

  return (
    <DataPageShell
      seoTitle="Most Active Stocks and Delivery % on NSE Today"
      seoDescription="The day's most traded NSE stocks by value and the highest delivery percentages, with any stock's three-month delivery history. From NSE's daily bhavcopy."
      path="/markets/delivery" title="Most active stocks and delivery %" crumb="Delivery %"
      description="Which stocks traded the most rupees today, and in which stocks most of the trading ended in delivery."
      faq={FAQ}
      actions={<DownloadCsv rows={rows} filename={`nse-${view}`} columns={csvColumns} />}
    >
      <SectionExplainer className="mb-6"><Term id="delivery-pct">delivery %</Term> is the share of a day's trading that was taken into demat accounts; the rest was bought and sold within the day.</SectionExplainer>
      <div role="group" aria-label="Ranking" className={`${segmentTrack} mb-3`}>
        <button type="button" aria-pressed={view === "active"} onClick={() => setView("active")} className={segmentItem(view === "active")}>Most traded by value</button>
        <button type="button" aria-pressed={view === "delivery"} onClick={() => setView("delivery")} className={segmentItem(view === "delivery")}>Highest delivery %</button>
      </div>
      <div className="mb-3 flex flex-wrap gap-3">
        <Segmented label="Segment" options={SEGMENTS} value={scope.segment} onChange={(segment) => setScope((s) => ({ ...s, segment }))} />
        <Segmented label="Company size" options={CAPS} value={scope.cap} onChange={(cap) => setScope((s) => ({ ...s, cap }))} />
      </div>
      <Loaded live={live} query={date === null ? dateQ : scoped.on ? scoped.query : q} empty={date === null || rows.length === 0} emptyText={scoped.on ? "No stock matches these filters." : "Daily figures appear after the first collection from NSE."} height="h-96">
        <h2 className="mb-2 font-heading text-base font-semibold">
          {view === "active" ? `Top ${TOP_ROWS} by value traded` : `Top ${TOP_ROWS} by delivery %`}
          {asOf && <span className="ml-2 text-sm font-normal text-muted-foreground">NSE equity segment, {asOf}</span>}
        </h2>
        <Board rows={rows} caption={view === "active" ? "Most traded NSE stocks by value" : "NSE stocks with the highest delivery percentage"} />
        <p className="mt-2 text-xs text-muted-foreground">
          Source: NSE daily bhavcopy · as of {asOf}. {view === "delivery" || scoped.on ? `Only stocks that traded at least ₹${MIN_TURNOVER_LACS / LACS_PER_CRORE} crore are ranked. ` : ""}Equity (EQ) series only.{scoped.on && <> {CAP_NOTE} {CASH_NOTE}</>}
        </p>
      </Loaded>
      <Lookup live={live} />
      <p className="mt-10 text-xs text-muted-foreground">Information only, not investment advice or a recommendation to buy or sell any security. See also <Link to="/markets/borrowing" className="underline underline-offset-4 hover:text-secondary">borrowed money and borrowed shares</Link>, <Link to="/markets/top-gainers" className="underline underline-offset-4 hover:text-secondary">market movers</Link> and <Link to="/bulk-block-deals" className="underline underline-offset-4 hover:text-secondary">bulk and block deals</Link>.</p>
    </DataPageShell>
  );
}
