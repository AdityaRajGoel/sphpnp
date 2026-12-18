import { Link, useParams } from "react-router-dom";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useQuery } from "@tanstack/react-query";
import Header from "@/components/Header";
import PageHeader, { HeaderStat } from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SymbolLink } from "@/components/markets/ActivitySection";
import { SectorPerformance } from "@/components/markets/SectorStrip";
import NotFound from "@/pages/NotFound";
import { lakhs, marketSnapshots, trackedSymbols, type Mover } from "@/lib/market-data";
import { MOVER_LISTS, columnsWithData, istDateTime, moverDescription, moverList, moverMetaDescription, type MoverColumn } from "@/lib/market-movers";
import { AutoTerm } from "@/components/ui/term";
import { fixed2 } from "@/lib/format-market";

const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
const crore = (v: number | null) => (v === null ? "—" : `₹${v.toLocaleString("en-IN", { maximumFractionDigits: v >= 100 ? 0 : 2 })} Cr`);

const COLUMN: Record<MoverColumn, { label: string; cell: (m: Mover) => string }> = {
  volume: { label: "Volume", cell: (m) => lakhs(m.volume === null ? null : Math.round(m.volume)) },
  volume_vs_week: { label: "vs 1-week avg", cell: (m) => (m.volume_vs_week === null ? "—" : `${m.volume_vs_week.toFixed(1)}×`) },
  value: { label: "Value", cell: (m) => crore(m.value_cr) },
};

/** The other lists, as links: each is its own crawlable page. */
export function MoverListNav({ current }: { current: string }) {
  return (
    <nav aria-label="Market movers" className="mb-4 flex flex-wrap gap-2">
      {MOVER_LISTS.map((list) => (
        <Link
          key={list.slug}
          to={`/markets/${list.slug}`}
          aria-current={list.slug === current ? "page" : undefined}
          className={`inline-flex min-h-9 items-center rounded-md border px-3 text-xs font-medium transition-colors ${
            list.slug === current ? "border-secondary bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground hover:border-secondary/50 hover:text-foreground"
          }`}
        >
          {list.label}
        </Link>
      ))}
      <Link
        to="/markets/gift-nifty"
        aria-current={current === "gift-nifty" ? "page" : undefined}
        className={`inline-flex min-h-9 items-center rounded-md border px-3 text-xs font-medium transition-colors ${
          current === "gift-nifty" ? "border-secondary bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground hover:border-secondary/50 hover:text-foreground"
        }`}
      >
        GIFT Nifty and pre-open
      </Link>
    </nav>
  );
}

export function MoverTable({ movers, columns, caption, tracked }: { movers: Mover[]; columns: MoverColumn[]; caption: string; tracked: Set<string> | undefined }) {
  const shown = columnsWithData(columns, movers);
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Stock</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Price (₹)</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Change</th>
            {shown.map((c, i) => <th key={c} scope="col" className={`whitespace-nowrap px-3 py-2.5 text-right font-medium ${i > 0 ? "hidden sm:table-cell" : ""}`}><AutoTerm>{COLUMN[c].label}</AutoTerm></th>)}
          </tr>
        </thead>
        <tbody>
          {movers.map((m) => (
            <tr key={m.symbol} className="border-t">
              <td className="px-4 py-2">
                <SymbolLink symbol={m.symbol} tracked={tracked} />
                {m.name && <div className="max-w-[220px] truncate text-xs text-muted-foreground">{m.name}</div>}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">{fixed2(m.price)}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${m.change_pct === null ? "" : m.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>{pct(m.change_pct)}</td>
              {shown.map((c, i) => <td key={c} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground ${i > 0 ? "hidden sm:table-cell" : ""}`}>{COLUMN[c].cell(m)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

const MarketMoversPage = () => {
  const { list: slug } = useParams();
  const list = moverList(slug);
  const snap = useQuery({
    queryKey: ["market-snapshot", list?.kind],
    queryFn: async () => (await marketSnapshots([list!.kind]))[0] ?? null,
    enabled: !!list,
    staleTime: 5 * 60_000,
  });
  const tracked = useQuery({ queryKey: ["tracked-symbols"], queryFn: trackedSymbols, staleTime: 60 * 60_000 });

  if (!list) return <NotFound />;
  const asOf = istDateTime(snap.data?.as_of ?? null);
  const movers = snap.data?.payload ?? [];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={list.seoTitle}
        description={moverMetaDescription(list, movers, snap.data?.as_of ?? null) ?? moverDescription(list, movers)}
        dateModified={snap.data?.as_of ?? undefined}
        breadcrumbs={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: list.label }]}
      />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: list.label }]} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader className="mb-6" eyebrow="Market movers" title={list.title} description={moverDescription(list, movers)}>
          {asOf && <HeaderStat label="As of" value={asOf} />}
          {!snap.isLoading && <HeaderStat label="Stocks" value={movers.length} />}
        </PageHeader>

        <MoverListNav current={list.slug} />

        {snap.isLoading ? (
          <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading market movers" /><Skeleton className="h-96 w-full" /></div>
        ) : snap.isError ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">This list could not be loaded. Please try again in a few minutes.</Card>
        ) : movers.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">No stocks on this list yet today. It fills in once trading starts at 9:15 am.</Card>
        ) : (
          <MoverTable movers={movers} columns={list.columns} caption={list.title} tracked={tracked.data} />
        )}

        <SectorPerformance />

        <p className="mt-6 text-xs text-muted-foreground">
          Source: NSE. The list refreshes every 15 minutes while the market is open and once more after the close. Prices can move after the time shown.
          Linked symbols open their stock page. This is market data, not investment advice.
        </p>
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
};

export default MarketMoversPage;
