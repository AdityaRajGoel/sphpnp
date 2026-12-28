import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import TrustTable from "@/components/trusts/TrustTable";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { shortDate } from "@/lib/market-data";
import { TRUST_SORTS, arrangeTrusts, loadTrusts, type TrustKind, type TrustSort } from "@/lib/trusts";

const STALE_MS = 30 * 60_000;
const KINDS: { id: TrustKind | "all"; label: string }[] = [{ id: "all", label: "All" }, { id: "reit", label: "REITs" }, { id: "invit", label: "InvITs" }];
const FAQ = [
  { q: "What is a REIT?", a: "A real estate investment trust owns buildings that earn rent, mostly offices and malls. Its units trade on the exchange like shares, and SEBI's rules make it pay out at least 90% of the cash it has available to distribute." },
  { q: "What is an InvIT?", a: "An infrastructure investment trust does the same with projects such as toll roads, power lines and gas pipelines. The projects often have a fixed life, so part of what it pays can be capital coming back." },
  { q: "What does 'paid in the year' mean?", a: "The payouts of the past 365 days added up, per unit, by ex-date. It is what was paid, not a rate that is promised. A trust listed for less than a year has fewer payouts in it." },
  { q: "Why does it matter what a payout is made of?", a: "Interest and dividend are income. Capital returned is part of the money put in coming back, which lowers what the trust still owns or is owed. Each part is taxed under its own rule." },
  { q: "Is this a recommendation to buy any trust?", a: "No. The pages report prices and payouts. They do not say which trust to buy." },
];

/** /reits: every REIT and InvIT that trades on NSE, with its price and what it paid in the past year. */
export default function TrustsPage() {
  const [kind, setKind] = useState<TrustKind | "all">("all");
  const [sort, setSort] = useState<TrustSort>("value");
  const query = useQuery({ queryKey: ["trusts"], queryFn: loadTrusts, staleTime: STALE_MS });
  const rows = useMemo(() => arrangeTrusts(query.data ?? [], kind, sort), [query.data, kind, sort]);
  const asOf = (query.data ?? []).reduce<string | null>((day, t) => (!day || t.as_of > day ? t.as_of : day), null);
  return (
    <DataPageShell
      path="/reits" seoTitle="REITs and InvITs on NSE: Prices and Payouts" seoDescription="Every REIT and InvIT on NSE with its price, what each unit was paid in the past year, and the payouts split into interest, dividend and capital."
      title="REITs and InvITs" crumb="REITs and InvITs" trail={[{ name: "Market Pulse", url: "/market-pulse" }]} faq={FAQ}
      description="Trusts that own offices, malls, roads and power lines, and pay out most of what they earn."
    >
      <div data-list-state={query.isPending ? "loading" : query.isError ? "error" : "ready"}>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Kind of trust" className={segmentTrack}>
            {KINDS.map((k) => <button key={k.id} type="button" aria-pressed={kind === k.id} className={segmentItem(kind === k.id)} onClick={() => setKind(k.id)}>{k.label}</button>)}
          </div>
          <div role="group" aria-label="Sort by" className={`${segmentTrack} max-w-full overflow-x-auto`}>
            {TRUST_SORTS.map((s) => <button key={s.id} type="button" aria-pressed={sort === s.id} className={`${segmentItem(sort === s.id)} whitespace-nowrap`} onClick={() => setSort(s.id)}>{s.label}</button>)}
          </div>
        </div>
        <section aria-labelledby="trusts-heading" className="mt-5">
          <h2 id="trusts-heading" className="mb-3 text-base font-semibold">
            {query.data ? `${rows.length} trusts` : "Trusts on NSE"}
            {asOf && <span className="ml-2 text-sm font-normal text-muted-foreground">Prices of {shortDate(asOf)}</span>}
          </h2>
          {query.isPending ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the trusts" /><Skeleton className="h-96 w-full" /></div>
            : query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">The trusts could not be loaded. Please try again shortly.</Card>
              : <TrustTable caption="REITs and InvITs on NSE" rows={rows} />}
        </section>
        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Prices from NSE's daily file and payouts from its corporate actions. "Share of price" divides the past year's payouts by the latest price; it is not a forecast. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
