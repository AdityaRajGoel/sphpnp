import { useCallback, useEffect, useMemo, useState } from "react";
import { useStackTable } from "@/hooks/use-stack-table";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import FilingLinks from "@/components/links/FilingLinks";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { istToday, shortDate, type Deal } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { partyPath } from "@/lib/deal-parties";
import {
  KINDS, KIND_LABEL, PAGE_SIZE, RANGES, SIDES, aggregateInvestors, dealValueCr, fetchDealsPage,
  fetchPricedDeals, filtersToParams, parseDealFilters, rangeStart, sortByValue, summariseDeals,
  type DealFilters, type InvestorActivity, type SortKey,
} from "@/lib/deals";

const DEAL_CSV_COLUMNS: CsvColumn<Deal>[] = [
  { header: "Date", value: (d) => d.trade_date }, { header: "Symbol", value: (d) => d.symbol }, { header: "Company", value: (d) => d.company }, { header: "Client", value: (d) => d.client },
  { header: "Type", value: (d) => KIND_LABEL[d.kind] }, { header: "Side", value: (d) => d.side }, { header: "Quantity", value: (d) => d.quantity }, { header: "Price (Rs)", value: (d) => d.price },
  { header: "Value (Rs crore)", value: (d) => { const v = dealValueCr(d); return v === null ? null : Number(v.toFixed(2)); } },
];

const SEARCH_DEBOUNCE_MS = 300;
const STALE_MS = 10 * 60_000;
const crore = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rupees = (v: number | null) => (v === null ? "—" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const shares = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN"));

const FAQ_ITEMS = [
  { q: "What is a bulk deal?", a: "A trade, or several trades on one day, in which a single client buys or sells more than 0.5% of a listed company's equity shares. The broker reports it to the exchange the same day, and NSE publishes the client's name, quantity and average price after the close." },
  { q: "What is a block deal?", a: "A single large trade, above a minimum order size set by SEBI, matched in a separate block-deal window rather than the normal market. Both the buyer and the seller are named in NSE's daily list." },
  { q: "What does the short-selling list show?", a: "The number of shares of each stock sold short that day, as reported to NSE. It carries no client name and no price, so these rows have no value in ₹ crore and are left out of the investor ranking." },
  { q: "Does a big buy or sell mean the share price will move?", a: "No. A deal records who traded and at what price; one side of every trade is a seller. Many large clients are trading firms that buy and sell the same stock on the same day. Read it as disclosure, not a signal." },
];

type SortHeaderProps = { label: string; sortKey: SortKey; filters: DealFilters; onSort: (key: SortKey) => void; align?: "left" | "right"; className?: string };

function SortHeader({ label, sortKey, filters, onSort, align = "right", className = "" }: SortHeaderProps) {
  const active = filters.sort === sortKey;
  const Icon = !active ? ArrowUpDown : filters.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (filters.dir === "asc" ? "ascending" : "descending") : undefined} className={`whitespace-nowrap bg-muted px-3 text-xs ${align === "right" ? "text-right" : "text-left"} ${className}`}>
      <button type="button" onClick={() => onSort(sortKey)} className={`inline-flex min-h-11 items-center gap-1 font-medium transition-colors hover:text-foreground md:min-h-0 ${active ? "text-foreground" : ""}`}>
        {label}
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      </button>
    </th>
  );
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">{label}</span>
      <div role="group" aria-label={label} className={segmentTrack}>
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={segmentItem(value === o.id)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function DealRow({ d }: { d: Deal }) {
  const value = dealValueCr(d);
  return (
    <tr>
      <th scope="row" className="sticky left-0 z-[1] bg-card px-3 text-left font-normal">
        <Link to={`/stock/${encodeURIComponent(d.symbol)}`} title={d.company ?? undefined} className="font-semibold hover:text-secondary hover:underline underline-offset-2">{d.symbol}</Link>
      </th>
      <td className="whitespace-nowrap px-3 text-muted-foreground">{shortDate(d.trade_date)}</td>
      <td className="max-w-[16rem] truncate px-3" title={d.client ?? undefined}>{d.client ? (d.kind === "short" ? d.client : <Link to={partyPath(d.client)} className="hover:text-secondary hover:underline underline-offset-2">{d.client}</Link>) : <span className="text-muted-foreground">Not disclosed</span>}</td>
      <td className="whitespace-nowrap px-3 text-muted-foreground">{KIND_LABEL[d.kind]}</td>
      <td className="whitespace-nowrap px-3">{d.side === "buy" ? "Buy" : d.side === "sell" ? "Sell" : "—"}</td>
      <td className="px-3 text-right">{shares(d.quantity)}</td>
      <td className="px-3 text-right">{rupees(d.price)}</td>
      <td className="px-3 text-right font-medium">{value === null ? "—" : crore(value)}</td>
    </tr>
  );
}

function InvestorPanel({ rows, isPending, isError, rangeLabel }: { rows: InvestorActivity[]; isPending: boolean; isError: boolean; rangeLabel: string }) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="p-4 pb-2">
        <h2 id="investors" className="font-heading text-base font-semibold">Most active investors in this range</h2>
        <p className="text-xs text-muted-foreground">Bulk and block deals in the last {rangeLabel}, by value traded. Select a name for all of its deals, or <Link to="/bulk-block-deals/investors" className="font-medium text-secondary hover:underline">browse all investors</Link>.</p>
      </div>
      {isPending ? (
        <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
      ) : isError ? (
        <p className="p-4 text-sm text-muted-foreground">The investor ranking could not be loaded. Try again shortly.</p>
      ) : rows.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No bulk or block deals in this range.</p>
      ) : (
        <ol className="border-t border-border">
          {rows.map((r) => (
            <li key={r.client} className="border-b border-border last:border-0">
              <Link to={partyPath(r.client)} className="block w-full px-4 py-2.5 text-left transition-colors hover:bg-muted/40">
                <span className="block truncate text-sm font-medium" title={r.client}>{r.client}</span>
                <span className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs tabular-nums text-muted-foreground">
                  <span>₹{crore(r.grossCr)} cr · {r.deals} deal{r.deals === 1 ? "" : "s"}, {r.stocks} stock{r.stocks === 1 ? "" : "s"}</span>
                  <span className="text-foreground">{Math.abs(r.netCr) < 0.005 ? "Net nil" : `Net ${r.netCr > 0 ? "bought" : "sold"} ₹${crore(Math.abs(r.netCr))} cr`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function latestLine(label: string, d: Deal | null) {
  if (!d) return null;
  const value = dealValueCr(d);
  return ` The latest ${label} deal: ${d.client ?? "a client"} ${d.side === "buy" ? "bought" : "sold"} ${shares(d.quantity)} shares of ${d.symbol} at ${rupees(d.price)} on ${shortDate(d.trade_date)}${value === null ? "" : ` (₹${crore(value)} crore)`}.`;
}

/**
 * /bulk-block-deals: every bulk, block and short-selling deal NSE disclosed in
 * a chosen range, filtered and paged on the server, with the most active
 * clients beside it. Filters live in the URL so a view can be shared.
 */
export default function BulkBlockDealsPage() {
  const stackRef = useStackTable();
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => parseDealFilters(searchParams), [searchParams]);
  const [term, setTerm] = useState(filters.q);
  const [valueShown, setValueShown] = useState(PAGE_SIZE);
  const live = !isPrerender();
  const today = istToday();
  const from = rangeStart(filters.range, today);
  const rangeLabel = RANGES.find((r) => r.id === filters.range)!.label;

  const update = useCallback((patch: Partial<DealFilters>) => {
    setSearchParams((prev) => filtersToParams({ ...parseDealFilters(prev), ...patch }), { replace: true });
    setValueShown(PAGE_SIZE);
  }, [setSearchParams]);

  useEffect(() => {
    if (term.trim() === filters.q.trim()) return;
    const id = setTimeout(() => update({ q: term }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [term, filters.q, update]);

  const onSort = (key: SortKey) =>
    update(filters.sort === key ? { dir: filters.dir === "asc" ? "desc" : "asc" } : { sort: key, dir: key === "symbol" || key === "client" ? "asc" : "desc" });

  const byValue = filters.sort === "value";
  const q = filters.q.trim();
  // A value sort reads the priced deals instead; this query then only supplies the count.
  const serverSort = byValue ? { sort: "date" as const, dir: "desc" as const } : { sort: filters.sort, dir: filters.dir };
  const pages = useInfiniteQuery({
    queryKey: ["deals-page", today, filters.range, filters.kind, filters.side, q, serverSort.sort, serverSort.dir],
    queryFn: ({ pageParam }) => fetchDealsPage({ ...filters, ...serverSort }, today, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (all.length * PAGE_SIZE < last.total ? all.length : undefined),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    enabled: live,
  });
  const rangeDeals = useQuery({
    queryKey: ["priced-deals", today, filters.range, "all", "all", ""],
    queryFn: () => fetchPricedDeals({ range: filters.range, kind: "all", side: "all", q: "" }, today),
    staleTime: STALE_MS,
    enabled: live,
  });
  const valueDeals = useQuery({
    queryKey: ["priced-deals", today, filters.range, filters.kind, filters.side, q],
    queryFn: () => fetchPricedDeals(filters, today),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    enabled: live && byValue,
  });

  const investors = useMemo(() => aggregateInvestors(rangeDeals.data ?? []), [rangeDeals.data]);
  const summary = useMemo(() => summariseDeals(rangeDeals.data ?? []), [rangeDeals.data]);
  const valueSorted = useMemo(() => sortByValue(valueDeals.data ?? [], filters.dir), [valueDeals.data, filters.dir]);

  const total = pages.data?.pages[0]?.total ?? null;
  const table = byValue
    ? { rows: valueSorted.slice(0, valueShown), total: valueSorted.length, hasMore: valueShown < valueSorted.length, more: () => setValueShown((n) => n + PAGE_SIZE), loadingMore: false, pending: valueDeals.isPending, error: valueDeals.isError, refetching: valueDeals.isPlaceholderData, retry: () => valueDeals.refetch() }
    : { rows: pages.data?.pages.flatMap((p) => p.rows) ?? [], total: total ?? 0, hasMore: pages.hasNextPage, more: () => pages.fetchNextPage(), loadingMore: pages.isFetchingNextPage, pending: pages.isPending, error: pages.isError && !pages.data, refetching: pages.isPlaceholderData, retry: () => pages.refetch() };
  const filtered = filters.kind !== "all" || filters.side !== "all" || q !== "";
  const partial = table.rows.length < table.total;

  const crumbs = [{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "Bulk and block deals" }];

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Bulk and Block Deals Today: Latest NSE Deals List"
        description="Latest NSE bulk, block and short-selling deals: client, quantity, price and value in ₹ crore, the most active investors, filters and a CSV download."
        breadcrumbs={crumbs}
        faqItems={FAQ_ITEMS.map((f) => ({ question: f.q, answer: f.a }))}
        jsonLd={{
          "@type": "Dataset",
          name: "NSE bulk, block and short-selling deals",
          description: "Daily bulk and block deals disclosed to NSE, with client, side, quantity and price, and NSE's short-selling quantities by stock.",
          url: "https://www.sphpnp.com/bulk-block-deals",
          isBasedOn: "https://www.nseindia.com/report-detail/display-bulk-and-block-deals",
          creator: { "@type": "Organization", name: "Rajat Finance", url: "https://www.sphpnp.com" },
          isAccessibleForFree: true,
          spatialCoverage: "India",
        }}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={table.pending && live ? "loading" : "ready"}>
        <PageHeader eyebrow="Big trades"
          title="Latest bulk and block deals from NSE"
          description="Large trades disclosed to NSE each trading day: who bought or sold, how many shares, at what price, and what the trade was worth. Short-selling quantities are included."
        />

        <p className="max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground" aria-live="polite">
          {!live || total === null ? (
            <>Choose a range of one week, one month or three months, then narrow it by deal type, buy or sell, a stock or a client.</>
          ) : (
            <>
              {total.toLocaleString("en-IN")} deal{total === 1 ? "" : "s"} between {shortDate(from)} and {shortDate(today)}{filtered ? " match these filters" : ""}.
              {summary.boughtCr + summary.soldCr > 0 && <> Across all bulk and block deals in the range, clients bought ₹{crore(summary.boughtCr)} crore and sold ₹{crore(summary.soldCr)} crore.</>}
              {latestLine("bulk", summary.latestBulk)}
              {latestLine("block", summary.latestBlock)}
            </>
          )}
        </p>

        <div className="mt-6 flex flex-wrap items-end gap-x-5 gap-y-3">
          <Segmented label="Range" options={RANGES} value={filters.range} onChange={(range) => update({ range })} />
          <Segmented label="Deal type" options={KINDS} value={filters.kind} onChange={(kind) => update({ kind })} />
          <Segmented label="Side" options={SIDES} value={filters.side} onChange={(side) => update({ side })} />
          <div className="flex w-full flex-col gap-1 sm:w-72">
            <label htmlFor="deal-search" className="text-xs font-medium text-muted-foreground">Stock or client</label>
            <Input id="deal-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. RELIANCE or HDFC Mutual Fund" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="deals-heading" className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 id="deals-heading" className="font-heading text-base font-semibold">
                Deals{table.total > 0 && !table.pending ? <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">showing {table.rows.length.toLocaleString("en-IN")} of {table.total.toLocaleString("en-IN")}</span> : null}
                {table.refetching && <span className="ml-2 text-sm font-normal text-muted-foreground">Updating…</span>}
              </h2>
              <div className="flex items-center gap-3">
                {partial && table.rows.length > 0 && <span className="text-xs text-muted-foreground">CSV holds the {table.rows.length.toLocaleString("en-IN")} rows loaded</span>}
                <DownloadCsv rows={table.rows} columns={DEAL_CSV_COLUMNS} filename="bulk-block-deals" />
              </div>
            </div>
            {byValue && <p className="mb-2 text-xs text-muted-foreground">Sorted by value: bulk and block deals only, since short-selling rows carry no price.</p>}

            {!live || table.pending ? (
              <Skeleton className="h-[28rem] w-full" />
            ) : table.error ? (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                The deals could not be loaded right now.
                <Button variant="outline" size="sm" className="ml-3 h-11 md:h-9" onClick={table.retry}>Try again</Button>
              </Card>
            ) : table.rows.length === 0 ? (
              <EmptyState text={`No deals match these filters between ${shortDate(from)} and ${shortDate(today)}. Try a longer range or clear the search.`} />
            ) : (
              <Card className="max-h-[70vh] overflow-auto p-0 [contain:paint]">
                <table ref={stackRef} className="stack-table data-table w-full min-w-[56rem] text-sm tabular-nums">
                  <caption className="sr-only">Bulk, block and short-selling deals, {rangeLabel}. Column headers sort the table.</caption>
                  <thead className="sticky top-0 z-[2]">
                    <tr>
                      <SortHeader label="Stock" sortKey="symbol" filters={filters} onSort={onSort} align="left" className="sticky left-0 z-[3]" />
                      <SortHeader label="Date" sortKey="date" filters={filters} onSort={onSort} align="left" />
                      <SortHeader label="Client" sortKey="client" filters={filters} onSort={onSort} align="left" />
                      <th scope="col" className="bg-muted px-3 text-left text-xs">Type</th>
                      <th scope="col" className="bg-muted px-3 text-left text-xs">Side</th>
                      <SortHeader label="Quantity" sortKey="quantity" filters={filters} onSort={onSort} />
                      <SortHeader label="Price" sortKey="price" filters={filters} onSort={onSort} />
                      <SortHeader label="Value (₹ cr)" sortKey="value" filters={filters} onSort={onSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {table.rows.map((d) => <DealRow key={d.deal_key} d={d} />)}
                  </tbody>
                </table>
              </Card>
            )}

            {live && table.hasMore && !table.error && (
              <div className="mt-3 flex justify-center">
                <Button variant="outline" className="h-11" onClick={table.more} disabled={table.loadingMore}>
                  {table.loadingMore ? "Loading…" : `Show ${Math.min(PAGE_SIZE, table.total - table.rows.length).toLocaleString("en-IN")} more`}
                </Button>
              </div>
            )}
          </section>

          <aside aria-labelledby="investors" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <InvestorPanel rows={investors} isPending={!live || rangeDeals.isPending} isError={rangeDeals.isError} rangeLabel={rangeLabel} />
          </aside>
        </div>

        <FilingLinks here="/bulk-block-deals" />
        <p className="mt-8 text-xs text-muted-foreground">
          From NSE&apos;s daily bulk deal, block deal and short-selling disclosures, stored as published after each session; value is quantity times the reported price. NSE also puts a large block deal in its bulk list; here it is shown and counted once, as a block deal, unless you pick one list. Information only, not investment advice or a recommendation to buy or sell any security.
          See also <Link to="/fii-dii-data" className="underline underline-offset-4 hover:text-secondary">FII &amp; DII data</Link> and <Link to="/market-pulse" className="underline underline-offset-4 hover:text-secondary">Market Pulse</Link>.
        </p>
      </main>
      <FAQ title="Bulk and block deals: common questions" subtitle="About the disclosures on this page." items={FAQ_ITEMS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
