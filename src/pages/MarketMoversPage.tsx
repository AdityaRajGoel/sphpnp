import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMemo } from "react";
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
import { CAP_NOTE, CASH_NOTE, MoverFilterBar } from "@/components/markets/MoverFilters";
import { foSymbols, indexConstituents, listingOf, marketSnapshots, shareCount, shortDate, type Mover } from "@/lib/market-data";
import { filterListed, filterSearch, isFiltered, rankUniverse, readFilter, withListing, type ListFilter, type MoverPool } from "@/lib/mover-filters";
import { MOVERS_QUERY, tradedAt } from "@/lib/movers-universe";
import type { MoverList } from "@/lib/home-movers";
import { loadPeriodChanges, rankPeriod } from "@/lib/period-returns";
import { overPeriod } from "@/lib/periods";
import { MOVER_LISTS, columnsWithData, istDateTime, moverDescription, moverList, moverMetaDescription, type MoverColumn } from "@/lib/market-movers";
import { AutoTerm } from "@/components/ui/term";
import { crore2, fixed2, signedPercent } from "@/lib/format-market";

const pct = (v: number | null) => (v === null ? "—" : signedPercent(v));

const COLUMN: Record<MoverColumn, { label: string; cell: (m: Mover) => string }> = {
  volume: { label: "Volume", cell: (m) => shareCount(m.volume === null ? null : Math.round(m.volume)) },
  volume_vs_week: { label: "vs 1-week avg", cell: (m) => (m.volume_vs_week === null ? "—" : `${m.volume_vs_week.toFixed(1)}×`) },
  value: { label: "Value", cell: (m) => crore2(m.value_cr) },
};

/** NSE cuts these lists at 20 rows, so a filter ranks the whole universe instead of NSE's rows. */
const RANKED: Record<string, MoverList> = { gainers: "gainers", losers: "losers", most_active_value: "active" };

const RANKED_NOTE = "With a filter on, the list ranks the main-board stocks we track, not only NSE's top 20. While the market is open, that is the stocks with live prices.";
const LISTED_NOTE = "With a filter on, the list shows the matching stocks from NSE's list. A stock whose size or traded value we do not have is left out of those filters.";

const PERIOD_NOTE = "The change is from the last close on or before the day the period starts to the latest close, without dividends. A stock is left out if it did not trade through the whole period, or had a demerger or rights issue we cannot adjust for.";
/** The lists that can be ranked over more than a day. */
const PERIOD_LISTS: Record<string, "gainers" | "losers"> = { gainers: "gainers", losers: "losers" };

/** The other lists, as links: each is its own crawlable page. `search` carries the filter to the next list. */
export function MoverListNav({ current, search = "" }: { current: string; search?: string }) {
  return (
    <nav aria-label="Market movers" className="mb-4 flex flex-wrap gap-2">
      {MOVER_LISTS.map((list) => (
        <Link
          key={list.slug}
          to={`/markets/${list.slug}${search}`}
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

export function MoverTable({ movers, columns, caption, tracked, change = "Change" }: { movers: Mover[]; columns: MoverColumn[]; caption: string; tracked: Set<string> | undefined; change?: string }) {
  const shown = columnsWithData(columns, movers);
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Stock</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Price (₹)</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">{change}</th>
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

/** What a filter needs beyond NSE's list, loaded only once one is set. Null until every part it uses is in. */
function useMoverPool(filter: ListFilter): { pool: MoverPool | null; asOf: string; failed: boolean } {
  const on = isFiltered(filter);
  const universe = useQuery({ ...MOVERS_QUERY, enabled: on });
  const fno = useQuery({ queryKey: ["fo-symbols"], queryFn: foSymbols, staleTime: 24 * 60 * 60_000, retry: 1, enabled: on && filter.segment !== "all" });
  const members = useQuery({ queryKey: ["index-members", filter.index], queryFn: () => indexConstituents(filter.index!), staleTime: 24 * 60 * 60_000, retry: 1, enabled: filter.index !== null });
  const pool = useMemo(() => {
    if (!universe.data || (filter.segment !== "all" && !fno.data) || (filter.index !== null && !members.data)) return null;
    return {
      rows: filter.period === "1d" ? universe.data.session : universe.data.all, caps: universe.data.caps, fno: fno.data ?? new Set<string>(),
      members: filter.index ? new Set(members.data!.map((m) => m.symbol)) : null,
    };
  }, [universe.data, fno.data, members.data, filter.segment, filter.index, filter.period]);
  return { pool, asOf: universe.data?.asOf ?? "", failed: on && (universe.isError || (filter.segment !== "all" && fno.isError) || (filter.index !== null && members.isError)) };
}

const MarketMoversPage = () => {
  const { list: slug } = useParams();
  const list = moverList(slug);
  const [params, setParams] = useSearchParams();
  const asked = readFilter(params);
  const periodList = list ? PERIOD_LISTS[list.kind] : undefined;
  // The address keeps the period on the lists that cannot use it, so it is still there on the way back.
  const filter: ListFilter = periodList ? asked : { ...asked, period: "1d" };
  const period = filter.period;
  const filtered = isFiltered(filter);
  const snap = useQuery({
    queryKey: ["market-snapshot", list?.kind],
    queryFn: async () => (await marketSnapshots([list!.kind]))[0] ?? null,
    enabled: !!list,
    staleTime: 5 * 60_000,
  });
  const symbols = (snap.data?.payload ?? []).map((m) => m.symbol);
  const listing = useQuery({ queryKey: ["listing-of", list?.kind, symbols], queryFn: () => listingOf(symbols), enabled: symbols.length > 0, staleTime: 60 * 60_000 });
  const { pool, asOf: rankedAt, failed: poolFailed } = useMoverPool(filter);
  const changes = useQuery({
    queryKey: ["period-changes", period], queryFn: () => loadPeriodChanges(period === "1d" ? "1w" : period),
    enabled: period !== "1d", staleTime: 60 * 60_000, retry: 1,
  });

  if (!list) return <NotFound />;
  const overTime = periodList !== undefined && period !== "1d";
  const ready = pool !== null && (!overTime || changes.data !== undefined);
  const failed = poolFailed || (overTime && changes.isError);
  const ranked = RANKED[list.kind];
  const nse = withListing(snap.data?.payload ?? [], listing.data);
  const movers = !filtered ? nse : !pool || !ready ? [] : overTime ? rankPeriod(pool, changes.data ?? [], periodList, filter) : ranked ? rankUniverse(pool, ranked, filter) : filterListed(nse, pool, filter);
  const loading = filtered && ranked ? !ready && !failed : snap.isLoading || (filtered && !ready && !failed);
  const error = filtered && ranked ? failed : snap.isError || failed;
  const closedOn = overTime ? changes.data?.[0]?.trade_date : undefined;
  const asOf = overTime ? closedOn && `Close of ${shortDate(closedOn)}` : istDateTime(filtered && ranked ? tradedAt(rankedAt) : snap.data?.as_of ?? null);
  const title = overTime ? `${list.label} on NSE ${overPeriod(period)}` : list.title;
  // Every ranked row is a company with a page; NSE's rows need our company list to say so.
  const tracked = filtered && ranked ? new Set(movers.map((m) => m.symbol)) : new Set(listing.data?.names.keys());
  const setFilter = (next: ListFilter) => setParams(new URLSearchParams(filterSearch(next)), { replace: true, preventScrollReset: true });

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={list.seoTitle}
        description={moverMetaDescription(list, nse, snap.data?.as_of ?? null) ?? moverDescription(list, nse)}
        dateModified={snap.data?.as_of ?? undefined}
        breadcrumbs={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: list.label }]}
      />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: list.label }]} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader className="mb-6" eyebrow="Market movers" title={title} description={overTime ? `The stocks that ${periodList === "gainers" ? "rose" : "fell"} most ${overPeriod(period)}, measured on closing prices and adjusted for splits and bonus issues.` : filtered ? (ranked ? RANKED_NOTE : LISTED_NOTE) : moverDescription(list, nse)}>
          {asOf && <HeaderStat label="As of" value={asOf} />}
          {!loading && !error && <HeaderStat label="Stocks" value={movers.length} />}
        </PageHeader>

        <MoverListNav current={list.slug} search={filterSearch(asked)} />
        <MoverFilterBar filter={filter} onChange={(next) => setFilter(periodList ? next : { ...next, period: asked.period })} periods={periodList !== undefined} />

        <p role="status" className="sr-only">{filtered && !loading && !error ? `${movers.length} stocks match` : ""}</p>
        <div>
          {loading ? (
            <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading market movers" /><Skeleton className="h-96 w-full" /></div>
          ) : error ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">This list could not be loaded. Please try again in a few minutes.</Card>
          ) : movers.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              {filtered ? "No stock on this list matches the filters. Try a wider size, index or traded value." : "No stocks on this list yet today. It fills in once trading starts at 9:15 am."}
            </Card>
          ) : (
            <MoverTable movers={movers} columns={list.columns} caption={title} tracked={tracked} change={overTime ? "Change over the period" : undefined} />
          )}
        </div>
        {filtered && (
          <p className="mt-3 text-xs text-muted-foreground">
            {overTime && <>{PERIOD_NOTE} </>}{CAP_NOTE} {CASH_NOTE}
          </p>
        )}

        <SectorPerformance />

        <p className="mt-6 text-xs text-muted-foreground">
          {overTime ? "Source: NSE closing prices and corporate actions. The list refreshes each evening." : "Source: NSE. The list refreshes every 15 minutes while the market is open and once more after the close. Prices can move after the time shown."}{" "}
          Linked symbols open their stock page. This is market data, not investment advice.
        </p>
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
};

export default MarketMoversPage;
