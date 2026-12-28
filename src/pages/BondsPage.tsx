import { Link } from "react-router-dom";
import { useQueries, useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import BondTable from "@/components/bonds/BondTable";
import BondTabs from "@/components/bonds/BondTabs";
import GoldBondTable from "@/components/bonds/GoldBondTable";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useStackTable } from "@/hooks/use-stack-table";
import { BOND_SECTIONS, GOLD_PATH, bondPath } from "@/lib/bond-sections";
import { fetchBondSummary, fetchBonds, fetchGoldBonds, rupees, type BondSummary, type GoldBondRow } from "@/lib/bonds";
import { shortDate } from "@/lib/market-data";

const STALE_MS = 30 * 60_000;
const TOP = 5;
const cell = "px-3 py-2.5 text-right tabular-nums";

const FAQ_ITEMS = [
  { q: "What is a bond?", a: "A loan you can buy and sell. The borrower, a government or a company, pays interest at a fixed rate called the coupon and gives back the face value on the maturity date." },
  { q: "Why is a bond's price above or below ₹100?", a: "Two reasons. The price paid on NSE includes the interest built up since the last payment. And when new bonds pay more than an old one, the old one sells for less, so that its yield matches." },
  { q: "What is the difference between coupon and yield?", a: "The coupon is the interest on the face value and does not change. The yield is the yearly return from buying at today's price and holding to maturity, with interest and the gain or loss to face value both counted." },
  { q: "Are bonds safe?", a: "Government of India bonds and treasury bills carry the government's own promise to repay. A company bond can miss a payment if the company runs into trouble. Any bond can also be hard to sell before maturity, because many go days without a trade." },
  { q: "Is this a recommendation to buy any bond?", a: "No. The pages report what is listed and what traded. They do not say which bond to buy." },
];

function SummaryTable({ rows, gold }: { rows: BondSummary[]; gold: GoldBondRow[] }) {
  const ref = useStackTable();
  const goldDay = gold.reduce<string | null>((day, b) => (b.traded_on && (!day || b.traded_on > day) ? b.traded_on : day), null);
  const goldToday = gold.filter((b) => b.traded_on === goldDay && goldDay !== null);
  const lines = [
    ...BOND_SECTIONS.flatMap((s) => { const r = rows.find((x) => x.kind === s.kind); return r ? [{ ...r, label: s.title, to: bondPath(s), about: s.about }] : []; }),
    { label: "Sovereign gold bonds", to: GOLD_PATH, about: "Government bonds priced in grams of gold, with 2.5% interest a year on the issue price.", listed: gold.length, traded: goldToday.length, traded_on: goldDay, value: goldToday.reduce((sum, b) => sum + (b.value ?? 0), 0), outstanding: null },
  ];
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Bonds listed on NSE by kind</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Kind</th>{["Listed", "Traded", "Value traded", "Last day traded", "Amount owed"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.to} className="border-t">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                <Link to={l.to} className="text-secondary hover:underline underline-offset-2">{l.label}</Link>
                <span className="block max-w-md text-xs text-muted-foreground">{l.about}</span>
              </th>
              <td className={cell}>{l.listed.toLocaleString("en-IN")}</td>
              <td className={cell}>{l.traded.toLocaleString("en-IN")}</td>
              <td className={cell}>{rupees(l.value)}</td>
              <td className={cell}>{shortDate(l.traded_on)}</td>
              <td className={cell}>{rupees(l.outstanding)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** /bonds: every kind of bond listed on NSE, and what traded most on the latest day. */
export default function BondsPage() {
  const summary = useQuery({ queryKey: ["bond-summary"], queryFn: fetchBondSummary, staleTime: STALE_MS });
  const gold = useQuery({ queryKey: ["gold-bonds"], queryFn: fetchGoldBonds, staleTime: STALE_MS });
  const tops = useQueries({ queries: BOND_SECTIONS.map((s) => ({ queryKey: ["bonds", s.kind, "", true, "traded", TOP], queryFn: () => fetchBonds({ kind: s.kind, term: "", tradedOnly: true, sort: "traded" as const, limit: TOP }), staleTime: STALE_MS })) });
  const failed = summary.isError || gold.isError;
  const ready = summary.data && gold.data && tops.every((t) => !t.isPending);
  const topGold = [...(gold.data ?? [])].filter((b) => b.value !== null).sort((a, b) => (b.traded_on ?? "").localeCompare(a.traded_on ?? "") || (b.value ?? 0) - (a.value ?? 0)).slice(0, TOP);
  return (
    <DataPageShell
      path="/bonds" seoTitle="Bonds in India: Prices, Yields and Maturity" title="Bonds listed on NSE" crumb="Bonds" faq={FAQ_ITEMS}
      seoDescription="Government bonds, treasury bills, state bonds, company bonds and gold bonds on NSE, with the latest traded price, coupon, maturity date and yield."
      description="Government, state, company and gold bonds, with the price each last traded at, its coupon and when it is repaid."
    >
      <BondTabs />
      <div data-list-state={failed ? "error" : ready ? "ready" : "loading"}>
        {failed ? <Card className="p-8 text-center text-sm text-muted-foreground">The bond lists could not be loaded. Please try again shortly.</Card>
          : !ready ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading bonds" /><Skeleton className="h-96 w-full" /></div>
          : (
            <>
              <SummaryTable rows={summary.data} gold={gold.data} />
              {BOND_SECTIONS.map((s, i) => {
                const rows = tops[i].data?.rows ?? [];
                return rows.length > 0 && (
                  <section key={s.slug} aria-labelledby={`top-${s.slug}`} className="mt-10">
                    <SectionHeading id={`top-${s.slug}`} title={s.title} subtitle="Most traded by value on the latest day." />
                    <div className="mt-4"><BondTable bonds={rows} kind={s.kind} caption={`Most traded: ${s.title}`} /></div>
                    <Link to={bondPath(s)} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-secondary hover:underline">{`All ${s.one}s`}</Link>
                  </section>
                );
              })}
              {topGold.length > 0 && (
                <section aria-labelledby="top-gold" className="mt-10">
                  <SectionHeading id="top-gold" title="Sovereign gold bonds" subtitle="Most traded by value on the latest day." />
                  <div className="mt-4"><GoldBondTable bonds={topGold} caption="Most traded gold bonds" /></div>
                  <Link to={GOLD_PATH} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-secondary hover:underline">All gold bonds</Link>
                </section>
              )}
            </>
          )}
      </div>
      <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
        Source: NSE&apos;s lists of debt securities and gold bonds, once each trading evening. Most government bonds change hands between banks, away from the exchange, so NSE&apos;s small trades can be far from that market; the official rates are on <Link to="/economy/rates" className="underline underline-offset-4 hover:text-secondary">interest rates</Link>. For information only, not investment advice.
      </p>
    </DataPageShell>
  );
}
