import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import BondTabs from "@/components/bonds/BondTabs";
import GoldBondTable from "@/components/bonds/GoldBondTable";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { GOLD_PATH } from "@/lib/bond-sections";
import { fetchGoldBonds, type GoldBondRow } from "@/lib/bonds";

const STALE_MS = 30 * 60_000;
const SORTS = [{ id: "matures", label: "Repaid soonest" }, { id: "traded", label: "Most traded" }] as const;
type Sort = (typeof SORTS)[number]["id"];

const FAQ_ITEMS = [
  { q: "What is a sovereign gold bond?", a: "A Government of India bond priced in grams of gold. It runs for eight years, pays 2.5% a year on its issue price, and at the end pays the rupee price of the gold it stands for." },
  { q: "Why do two gold bonds trade at different prices?", a: "Each stands for one gram of the same gold, but they are repaid in different years, pay interest on different issue prices, and have few buyers and sellers. A bond with a higher issue price pays more rupees of interest." },
  { q: "What is interest on price?", a: "The 2.5% is counted on the issue price and never changes. Interest on price is the same rupees set against what the bond costs today, so it is lower for bonds issued when gold was cheaper." },
  { q: "How do I read a name like SGBAUG28V?", a: "SGB is sovereign gold bond, AUG28 the month it is repaid, August 2028, and V the series it was sold in." },
];

const byTrade = (a: GoldBondRow, b: GoldBondRow) => (b.traded_on ?? "").localeCompare(a.traded_on ?? "") || (b.value ?? 0) - (a.value ?? 0);

/** /bonds/gold: every sovereign gold bond on NSE. */
export default function GoldBondsPage() {
  const [sort, setSort] = useState<Sort>("matures");
  const q = useQuery({ queryKey: ["gold-bonds"], queryFn: fetchGoldBonds, staleTime: STALE_MS });
  const rows = useMemo(() => (sort === "traded" ? [...(q.data ?? [])].sort(byTrade) : q.data ?? []), [q.data, sort]);
  return (
    <DataPageShell
      path={GOLD_PATH} seoTitle="Sovereign Gold Bonds: Price, Issue Price and Maturity" title="Sovereign gold bonds" crumb="Gold bonds" trail={[{ name: "Bonds", url: "/bonds" }]} faq={FAQ_ITEMS}
      seoDescription="Every sovereign gold bond on NSE with its price a gram, issue price, change since issue, interest on today's price and the month it is repaid."
      description="Government bonds priced in grams of gold. Each one with its price a gram, its issue price and the month it is repaid."
    >
      <BondTabs />
      <div data-list-state={q.isError ? "error" : q.data ? "ready" : "loading"}>
        {q.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">The gold bond list could not be loaded. Please try again shortly.</Card>
          : !q.data ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading gold bonds" /><Skeleton className="h-96 w-full" /></div>
          : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold">{rows.length} gold bonds</h2>
                <div role="group" aria-label="Sort by" className={segmentTrack}>
                  {SORTS.map((s) => <button key={s.id} type="button" aria-pressed={sort === s.id} className={segmentItem(sort === s.id)} onClick={() => setSort(s.id)}>{s.label}</button>)}
                </div>
              </div>
              <GoldBondTable bonds={rows} caption="Sovereign gold bonds on NSE" />
            </>
          )}
      </div>
      <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
        Prices are rupees a gram from trades on NSE, recorded once each trading evening. Compare them with <Link to="/commodities" className="underline underline-offset-4 hover:text-secondary">gold futures</Link>. For information only, not investment advice.
      </p>
    </DataPageShell>
  );
}
