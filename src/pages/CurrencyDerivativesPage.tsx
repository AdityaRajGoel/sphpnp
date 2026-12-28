import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import TrendChart from "@/components/economy/TrendChart";
import { DataCard, Loaded, Section } from "@/components/economy/parts";
import { Card } from "@/components/ui/card";
import Sparkline from "@/components/ui/sparkline";
import StatTile from "@/components/ui/stat-tile";
import { SectionExplainer, Term, AutoTerm } from "@/components/ui/term";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { changePct, currencyDerivatives, latestDay, mainContractSeries, type CdFutureRow } from "@/lib/derivs-data";
import { lakhs, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

const STALE_MS = 15 * 60_000;
const CRORE_IN_LAKH = 100;
const PAIRS = ["USDINR", "EURINR", "GBPINR", "JPYINR"] as const;
const PAIR_NAME: Record<string, string> = { USDINR: "US dollar", EURINR: "Euro", GBPINR: "Pound", JPYINR: "Yen (per 100)" };

const FAQ = [
  { q: "What is a currency future?", a: "A contract to buy or sell a foreign currency at a fixed rupee price on a fixed date, settled in rupees. One USDINR contract covers 1,000 US dollars. Residents can trade these on NSE only for the rupee pairs: dollar, euro, pound and yen." },
  { q: "Why does the futures price differ from today's rupee rate?", a: "A future is priced for a later date. The gap between the two largely reflects the interest-rate difference between India and the foreign country for the time left, so later contracts usually sit above the nearer ones." },
  { q: "What do open interest and put-call ratio say here?", a: "Open interest counts contracts still open at the close. The put-call ratio is open put contracts divided by open call contracts. Both describe positions that exist, not where the rupee will go." },
  { q: "Is this investment advice?", a: "No. The page reports NSE's closing figures for the day. It does not say whether to trade any contract." },
];

const signed = (v: number | null, digits = 2) => (v === null ? "—" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}%`);
const tone = (v: number | null) => (v === null || v === 0 ? "" : v > 0 ? "text-secondary" : "text-destructive");
const rate = (v: number | null) => (v === null ? "—" : v.toFixed(4));
const expiryLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

function Headline({ futures, symbol }: { futures: CdFutureRow[]; symbol: string }) {
  const series = useMemo(() => mainContractSeries(futures, symbol), [futures, symbol]);
  const last = series.at(-1);
  const day = latestDay(futures.filter((f) => f.symbol === symbol)).rows;
  const main = day.reduce<CdFutureRow | null>((b, r) => (b === null || r.oi > b.oi ? r : b), null);
  const move = main ? changePct(main.close, main.prev_close) : null;
  return (
    <StatTile
      label={`${symbol} · ${PAIR_NAME[symbol]}`}
      value={rate(last?.close ?? null)}
      badge={<span className={`text-xs font-medium tabular-nums ${tone(move)}`}>{signed(move)}</span>}
      trailing={<Sparkline values={series.flatMap((s) => (s.close === null ? [] : [s.close]))} label={`${symbol} main contract close, last ${series.length} sessions`} tone="neutral" />}
    />
  );
}

/** /markets/currency: NSE currency futures and options, closing figures by contract. */
export default function CurrencyDerivativesPage() {
  const live = !isPrerender();
  const [pair, setPair] = useState<string>("USDINR");
  const q = useQuery({ queryKey: ["cd-derivatives"], queryFn: currencyDerivatives, staleTime: STALE_MS, enabled: live });
  const futures = useMemo(() => q.data?.futures ?? [], [q.data]);
  const options = useMemo(() => q.data?.options ?? [], [q.data]);
  const newest = latestDay(futures);
  const board = newest.rows.filter((r) => r.symbol === pair).sort((a, b) => a.expiry.localeCompare(b.expiry));
  const series = useMemo(() => mainContractSeries(futures, pair), [futures, pair]);
  const optToday = latestDay(options).rows;
  const asOf = newest.date ? shortDate(newest.date) : null;
  const notYet = futures.length === 0;

  return (
    <DataPageShell
      seoTitle="Currency Futures and Options: USDINR Open Interest"
      seoDescription="NSE currency futures and options by contract: USDINR, EURINR, GBPINR and JPYINR closing prices, open interest, volume and put-call ratio, updated each evening."
      path="/markets/currency" title="Currency futures and options" crumb="Currency derivatives"
      description="How the rupee's futures and options on NSE closed: price, open interest and volume for the dollar, euro, pound and yen."
      faq={FAQ}
      actions={<DownloadCsv rows={board} filename={`nse-${pair.toLowerCase()}-futures`} columns={[
        { header: "Date", value: (r) => r.trade_date }, { header: "Contract", value: (r) => `${r.symbol} ${r.expiry}` },
        { header: "Close", value: (r) => r.close }, { header: "Previous close", value: (r) => r.prev_close },
        { header: "Open interest", value: (r) => r.oi }, { header: "OI change", value: (r) => r.oi_change },
        { header: "Volume", value: (r) => r.volume }, { header: "Turnover (Rs lakh)", value: (r) => r.turnover_lakh },
      ]} />}
    >
      <SectionExplainer className="mb-6">a currency future prices the rupee for a later date, and open interest counts how many contracts traders are still holding.</SectionExplainer>
      <Loaded live={live} query={q} empty={notYet} emptyText="Currency derivatives appear after the first collection from NSE." height="h-40">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PAIRS.map((p) => <Headline key={p} futures={futures} symbol={p} />)}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Close of the contract with the most open interest. Source: NSE currency derivatives bhavcopy · as of {asOf}.</p>

        <Section id="contracts" title="Contracts" subtitle="Every contract of one pair that traded or has open positions on the latest day.">
          <div role="group" aria-label="Currency pair" className={`${segmentTrack} mb-3 max-w-full overflow-x-auto`}>
            {PAIRS.map((p) => <button key={p} type="button" aria-pressed={pair === p} onClick={() => setPair(p)} className={segmentItem(pair === p)}>{p}</button>)}
          </div>
          {board.length === 0 ? (
            <p className="rounded-lg bg-card p-6 text-center text-sm text-muted-foreground">No {pair} contract traded on the latest day.</p>
          ) : (
            <Card className="overflow-x-auto p-0 [contain:paint]">
              <table className="data-table w-full min-w-[44rem] text-sm tabular-nums">
                <caption className="sr-only">{pair} futures contracts with price, open interest and volume</caption>
                <thead><tr>
                  <th scope="col" className="px-3 text-left"><AutoTerm>Expiry</AutoTerm></th>
                  <th scope="col" className="num px-3">Close (₹)</th>
                  <th scope="col" className="num px-3">Change</th>
                  <th scope="col" className="num px-3"><Term id="oi">Open interest</Term></th>
                  <th scope="col" className="num px-3"><Term id="oi-change">OI change</Term></th>
                  <th scope="col" className="num px-3">Contracts traded</th>
                  <th scope="col" className="num px-3">Turnover (₹ cr)</th>
                </tr></thead>
                <tbody>
                  {board.map((r) => {
                    const move = changePct(r.close, r.prev_close);
                    return (
                      <tr key={r.expiry}>
                        <th scope="row" className="px-3 text-left font-normal">{expiryLabel(r.expiry)}</th>
                        <td className="num px-3">{rate(r.close)}</td>
                        <td className={`num px-3 ${tone(move)}`}>{signed(move)}</td>
                        <td className="num px-3">{lakhs(r.oi)}</td>
                        <td className={`num px-3 ${tone(r.oi_change)}`}>{r.oi_change > 0 ? "+" : ""}{lakhs(r.oi_change).replace(/^-/, "−")}</td>
                        <td className="num px-3">{lakhs(r.volume)}</td>
                        <td className="num px-3">{(r.turnover_lakh / CRORE_IN_LAKH).toLocaleString("en-IN", { maximumFractionDigits: 1 })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Source: NSE · as of {asOf}. The spot rate NSE uses is the RBI reference rate; see <Link to="/economy/rates" className="underline underline-offset-4 hover:text-secondary">rupee reference rates</Link>.</p>
        </Section>

        <Section id="trend" title={`${pair} over the last sessions`} subtitle="Two charts on separate scales: the main contract's close, and the open interest across all its contracts.">
          <div className="grid gap-4 lg:grid-cols-2">
            <DataCard title="Main contract close" measure="Rupees per unit of foreign currency" source="NSE" asOf={asOf}>
              <TrendChart label={`${pair} main contract close by day`} data={series.map((s) => ({ x: s.x, close: s.close }))} series={[{ key: "close", name: "Close" }]}
                formatX={dayLabel} formatY={(v) => v.toFixed(2)} domain={["dataMin", "dataMax"]} />
            </DataCard>
            <DataCard title="Open interest, all contracts" measure="Contracts open at the close" source="NSE" asOf={asOf}>
              <TrendChart kind="bar" label={`${pair} total open interest by day`} data={series.map((s) => ({ x: s.x, oi: s.totalOi }))} series={[{ key: "oi", name: "Open interest" }]}
                formatX={dayLabel} formatY={(v) => lakhs(v)} />
            </DataCard>
          </div>
        </Section>

        <Section id="options" title="Currency options" subtitle="Open contracts summed over every strike and expiry; the put-call ratio compares puts to calls.">
          {optToday.length === 0 ? (
            <p className="rounded-lg bg-card p-6 text-center text-sm text-muted-foreground">No currency options data yet.</p>
          ) : (
            <Card className="overflow-x-auto p-0">
              <table className="data-table w-full min-w-[34rem] text-sm tabular-nums">
                <caption className="sr-only">Currency options open interest and put-call ratio by pair</caption>
                <thead><tr>
                  <th scope="col" className="px-3 text-left">Pair</th>
                  <th scope="col" className="num px-3">Call OI</th>
                  <th scope="col" className="num px-3">Put OI</th>
                  <th scope="col" className="num px-3"><Term id="pcr">Put-call ratio</Term></th>
                  <th scope="col" className="num px-3">Contracts traded</th>
                </tr></thead>
                <tbody>
                  {optToday.filter((o) => (PAIRS as readonly string[]).includes(o.symbol)).map((o) => (
                    <tr key={o.symbol}>
                      <th scope="row" className="px-3 text-left font-normal"><AutoTerm>{o.symbol}</AutoTerm></th>
                      <td className="num px-3">{lakhs(o.call_oi)}</td>
                      <td className="num px-3">{lakhs(o.put_oi)}</td>
                      <td className="num px-3">{o.pcr === null ? "—" : o.pcr.toFixed(2)}</td>
                      <td className="num px-3">{lakhs(o.call_volume + o.put_volume)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
          <p className="mt-2 text-xs text-muted-foreground">Source: NSE · as of {asOf}. Cross-currency pairs (EURUSD, GBPUSD, USDJPY) are not shown.</p>
        </Section>
      </Loaded>
      <p className="mt-10 text-xs text-muted-foreground">Information only, not investment advice or a recommendation to buy or sell any contract. See also <Link to="/economy" className="underline underline-offset-4 hover:text-secondary">the economy hub</Link> and <Link to="/market-pulse" className="underline underline-offset-4 hover:text-secondary">Market Pulse</Link>.</p>
    </DataPageShell>
  );
}
