import { useMemo } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { SectionHeading } from "@/components/markets/chart-kit";
import FundNavChart from "@/components/mutual-funds/FundNavChart";
import StockBonds from "@/components/stock/StockBonds";
import PayoutTable from "@/components/trusts/PayoutTable";
import TrustTable, { unitPrice } from "@/components/trusts/TrustTable";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import Figures from "@/components/world/Figures";
import { rupees } from "@/lib/bonds";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { shortDate } from "@/lib/market-data";
import { KIND_LONG, KIND_NAME, loadPayouts, loadTrustPrices, loadTrusts, paidByYear, paidShare, payoutParts, priceChange, tradedValue, trustDescription, trustPath, trustTitle, withPayouts, type Trust } from "@/lib/trusts";
import NotFound from "@/pages/NotFound";

const STALE_MS = 30 * 60_000;
const TRAIL = [{ name: "REITs and InvITs", url: "/reits" }];
const FAQ = [
  { q: "What is the ex-date?", a: "Units bought on or after the ex-date do not get that payout. Whoever held them at the close of the day before does." },
  { q: "What is 'capital returned'?", a: "Money the trust's projects paid back on the loans it gave them, or capital it handed back. It is not profit: it is part of what was invested coming back." },
  { q: "What does 'price change with payouts' count?", a: "The change in the unit price over a year with the year's payouts added, divided by the price a year ago. It assumes the payouts were kept in cash, not used to buy more units, and leaves out tax." },
  { q: "Why does the price often fall on the ex-date?", a: "The cash leaves the trust, so a unit is worth that much less to a new buyer. The fall and the payout belong together." },
];

function Payouts({ trust }: { trust: Trust }) {
  const query = useQuery({ queryKey: ["trust-payouts", trust.symbol], queryFn: () => loadPayouts(trust.symbol), staleTime: STALE_MS });
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const years = useMemo(() => paidByYear(rows), [rows]);
  const parts = payoutParts(trust);
  return (
    <section aria-labelledby="payouts" className="mt-10">
      <SectionHeading id="payouts" title="Payouts" subtitle="Per unit, by ex-date, with what each was made of." />
      {parts.length > 0 && (
        <div className="mt-4"><Figures label="What the past year's payouts were made of" figures={parts.map((p) => ({ label: p.label, value: plainNumber(p.share, 1, "%"), note: `${unitPrice(p.amount)} of the past year's payouts` }))} /></div>
      )}
      <div className="mt-4">
        {query.isPending ? <Skeleton className="h-72 w-full" />
          : rows.length > 0 ? <PayoutTable name={trust.name} rows={rows} />
            : <Card className="p-6 text-sm text-muted-foreground">{query.isError ? "The payouts could not be loaded. Please try again shortly." : "NSE lists no payout for this trust yet."}</Card>}
      </div>
      {years.length > 1 && (
        <><h3 className="mb-3 mt-6 text-base font-semibold">Paid by calendar year</h3>
          <Figures label="Paid by calendar year" figures={years.map((y, i) => ({ label: i === 0 ? `${y.year} so far` : String(y.year), value: unitPrice(y.amount), note: `${y.times} payout${y.times === 1 ? "" : "s"}` }))} /></>
      )}
    </section>
  );
}

function PriceRecord({ trust }: { trust: Trust }) {
  const query = useQuery({ queryKey: ["trust-prices", trust.symbol], queryFn: () => loadTrustPrices(trust.symbol), staleTime: STALE_MS });
  const prices = query.data ?? [];
  if (!query.isPending && prices.length < 2) return null;
  return (
    <section aria-labelledby="price" className="mt-10">
      <SectionHeading id="price" title="Price history" subtitle="Closing prices on NSE. Payouts are not added back." />
      <div className="mt-4">{query.isPending ? <Skeleton className="h-[22.5rem] w-full" /> : <FundNavChart navs={prices} name={trust.name} label="Price" />}</div>
    </section>
  );
}

/** /reits/:symbol: one trust's price, every payout with its parts, and the other trusts of its kind. Research only. */
export default function TrustPage() {
  const { symbol: raw = "" } = useParams();
  const symbol = raw.toUpperCase();
  const query = useQuery({ queryKey: ["trusts"], queryFn: loadTrusts, staleTime: STALE_MS });
  const trust = query.data?.find((t) => t.symbol === symbol);
  if (query.data && !trust) return <NotFound />;
  if (!trust) {
    return (
      <DataPageShell path={trustPath(symbol)} seoTitle={`${symbol}: Price and Payouts`} seoDescription="A listed trust's price and payouts on NSE." title={symbol} crumb={symbol} trail={TRAIL} description="Price and payouts.">
        <div data-list-state={query.isError ? "error" : "loading"}>
          {query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">This trust could not be loaded. Please try again shortly.</Card>
            : <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the trust" /><Skeleton className="h-96 w-full" /></div>}
        </div>
      </DataPageShell>
    );
  }
  const peers = (query.data ?? []).filter((t) => t.kind === trust.kind).sort((a, b) => a.name.localeCompare(b.name));
  const share = paidShare(trust);
  return (
    <DataPageShell
      path={trustPath(trust.symbol)} seoTitle={trustTitle(trust)} seoDescription={trustDescription(trust)} title={trust.name} crumb={trust.symbol} trail={TRAIL} faq={FAQ}
      description={`${trust.symbol} · ${KIND_NAME[trust.kind]}, ${trust.kind === "invit" ? "an" : "a"} ${KIND_LONG[trust.kind]} listed on NSE.`}
    >
      <div data-list-state="ready">
        <Figures label="Key figures" figures={[
          { label: "Price on NSE", value: unitPrice(trust.price), note: shortDate(trust.as_of) },
          { label: "Day change", value: signedPercent(trust.change_pct) },
          { label: "Paid in the past year", value: trust.paid_1y > 0 ? unitPrice(trust.paid_1y) : null, note: share === null ? undefined : `${plainNumber(share, 2, "%")} of the price, not a forecast` },
          { label: "Latest ex-date", value: trust.last_ex_date ? shortDate(trust.last_ex_date) : null, note: trust.last_amount === null ? undefined : `${unitPrice(trust.last_amount)} per unit` },
          { label: "Price, 1 year", value: priceChange(trust) === null ? null : signedPercent(priceChange(trust)), note: "Before payouts" },
          { label: "Price change with payouts", value: withPayouts(trust) === null ? null : signedPercent(withPayouts(trust)), note: "Over 1 year, payouts kept in cash" },
          { label: "Range over 1 year", value: trust.low_52 && trust.high_52 ? `${unitPrice(trust.low_52)} – ${unitPrice(trust.high_52)}` : null },
          { label: "Traded in the day", value: rupees(tradedValue(trust)), note: trust.deliv_pct === null ? undefined : `${plainNumber(trust.deliv_pct, 1, "%")} taken into delivery` },
        ]} />

        <Payouts trust={trust} />
        <PriceRecord trust={trust} />
        <StockBonds key={trust.symbol} symbol={trust.symbol} className="mt-10" />

        {peers.length > 1 && (
          <section aria-labelledby="peers" className="mt-10">
            <SectionHeading id="peers" title={trust.kind === "reit" ? "Every REIT on NSE" : "Every InvIT on NSE"} subtitle="In alphabetical order." />
            <div className="mt-4"><TrustTable caption={`${KIND_NAME[trust.kind]}s on NSE`} rows={peers} own={trust.symbol} /></div>
          </section>
        )}

        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          <span>Prices and payouts from NSE.</span> {trust.isin && <span>ISIN {trust.isin}. </span>}<span>A dash means the filing did not give that part, or its parts did not add up. Past payouts are not a promise of future ones. For information only, not investment advice.</span>
        </p>
      </div>
    </DataPageShell>
  );
}
