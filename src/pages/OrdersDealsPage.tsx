import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import EventRow from "@/components/stock/EventRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/markets/chart-kit";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { loadEventsSince, loadMarketEvents, loadOrderTotals, TOPICS, type EventSort, type EventTopic } from "@/lib/company-events";
import { istDay } from "@/lib/ist";
import { shortRupees } from "@/lib/stock-disclosures";
import { countedOver } from "../../supabase/functions/_shared/event-coverage";

const STALE_MS = 15 * 60_000;
const SEARCH_DEBOUNCE_MS = 300;
const PAGE_ROWS = 30;
const MAX_ROWS = 300;
const TOTALS_SHOWN = 12;
const SORTS: EventSort[] = ["newest", "largest", "share"];
const FAQ = [
  { q: "Where does this list come from?", a: "From the announcements companies must make to NSE when they win an order, buy or sell a business, sign an agreement or add a plant. Each row links to the filing. The list covers main-board and SME companies and is updated every night." },
  { q: "Why do some orders have no value or customer?", a: "Companies may leave out a value or a customer's name, usually because the contract is confidential. Where the amount typed into the form does not match the filing's own words, the amount is left out here too." },
  { q: "Does a large order mean the share price will rise?", a: "Not by itself. An order can take years to complete, may earn little profit, and may already have been expected. The page reports what was announced and nothing more." },
  { q: "What does the share of sales mean?", a: "It is the order's value divided by the company's sales in its latest full financial year. It shows how large the order is for that company. Many contracts run for years, so it does not say how much sales will rise. It is left out where no recent full year of sales is available." },
  { q: "Is an order counted twice if it is announced twice?", a: "No. A contract is often announced when it is awarded and again when it is signed. Both filings are listed, but an order of the same value from the same customer within six months counts once in totals and rankings. A lowest bid is not counted until the order is given." },
  { q: "Is every order a company wins on this list?", a: "No. Companies have to announce orders that are material to them, so small or routine orders are often missing, and totals cover only orders that were announced with a value." },
];

/** /orders-and-deals: what every listed company told NSE about new orders, deals and plants. */
export default function OrdersDealsPage() {
  const group = useId();
  const [params, setParams] = useSearchParams();
  const sort = SORTS.find((s) => s === params.get("sort")) ?? "newest";
  // Only orders are set against sales.
  const topic = sort === "share" ? "orders" : TOPICS.find((t) => t.topic === params.get("show"))?.topic ?? "all";
  const q = params.get("q") ?? "";
  const [term, setTerm] = useState(q);
  const [rows, setRows] = useState(PAGE_ROWS);

  const update = (patch: Record<string, string | null>) => {
    setRows(PAGE_ROWS);
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
      return next;
    }, { replace: true });
  };
  useEffect(() => {
    if (term.trim() === q) return;
    const id = setTimeout(() => update({ q: term.trim() || null }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
    // update only reads setParams, which is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, q]);

  const feed = useQuery({ queryKey: ["market-events", topic, sort, q, rows], queryFn: () => loadMarketEvents({ topic, sort, q, rows }), staleTime: STALE_MS, placeholderData: keepPreviousData });
  const totals = useQuery({ queryKey: ["order-totals"], queryFn: () => loadOrderTotals(TOTALS_SHOWN), staleTime: STALE_MS });
  const since = useQuery({ queryKey: ["events-since"], queryFn: loadEventsSince, staleTime: STALE_MS });
  const span = since.data === undefined ? "" : ` ${countedOver(since.data, istDay(new Date().toISOString()))}`;
  const events = feed.data?.events ?? [];
  const total = feed.data?.total ?? 0;

  return (
    <DataPageShell
      path="/orders-and-deals" seoTitle="Orders and Deals: New Contracts by Company"
      seoDescription="Orders won, acquisitions, joint ventures and new plants announced by companies listed on NSE, with the customer, the value and a link to each filing."
      title="Orders and deals" crumb="Orders and deals" trail={[{ name: "Market Pulse", url: "/market-pulse" }]} faq={FAQ}
      description="New orders, acquisitions, agreements and plants, as listed companies announced them to NSE."
    >
      <div data-list-state={feed.isPending ? "loading" : feed.isError ? "error" : "ready"}>
        <div className="flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Kind of announcement" className={segmentTrack}>
            {TOPICS.map((t) => <Segment key={t.topic} group={`${group}-topic`} selected={topic === t.topic} onClick={() => update({ show: t.topic === "all" ? null : t.topic as EventTopic, ...(sort === "share" && t.topic !== "orders" ? { sort: null } : {}) })}>{t.label}</Segment>)}
          </div>
          <div role="group" aria-label="Order of the list" className={segmentTrack}>
            {SORTS.map((s) => <Segment key={s} group={`${group}-sort`} selected={sort === s} onClick={() => update({ sort: s === "newest" ? null : s, ...(s === "share" ? { show: "orders" } : {}) })}>{s === "newest" ? "Newest" : s === "largest" ? `Largest${span}` : "Against sales"}</Segment>)}
          </div>
          <div className="w-full sm:w-72">
            <label htmlFor="events-search" className="sr-only">Search by company or customer</label>
            <Input id="events-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Company or customer" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
          </div>
        </div>
        <div className="mt-5 grid items-start gap-6 lg:grid-cols-12">
          <section aria-labelledby="events-heading" className="min-w-0 lg:col-span-8">
            <h2 id="events-heading" className="mb-3 text-base font-semibold">
              Announcements{total > 0 && <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{total.toLocaleString("en-IN")}</span>}
            </h2>
            {sort === "share" && <p className="mb-3 max-w-prose text-sm text-muted-foreground">Orders of the last twelve months, each with its value as a share of the company's latest full year of sales. A large order is usually earned over several years, so the share is not growth to expect in one.</p>}
            {feed.isPending ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the announcements" /><Skeleton className="h-96 w-full" /></div>
              : feed.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">The announcements could not be loaded. Please try again shortly.</Card>
                : events.length === 0 ? <EmptyState text="Nothing matches. Try another company, or show every kind of announcement." />
                  : <Card className="p-4 sm:p-5"><ul className="divide-y divide-border">{events.map((e) => <EventRow key={e.event_key} event={e} sales={feed.data?.sales.get(e.symbol)} showCompany />)}</ul></Card>}
            {events.length < total && rows < MAX_ROWS && (
              <Button variant="outline" className="mt-4 h-11" disabled={feed.isFetching} onClick={() => setRows(rows + PAGE_ROWS)}>{feed.isFetching ? "Loading" : "Show more"}</Button>
            )}
          </section>
          {(totals.data?.length ?? 0) > 0 && (
            <section aria-labelledby="totals-heading" className="min-w-0 lg:col-span-4">
              <h2 id="totals-heading" className="mb-3 text-base font-semibold">{`Largest order totals${span}`}</h2>
              <Card className="p-4 sm:p-5">
                <ol className="divide-y divide-border text-sm">
                  {totals.data!.map((t) => (
                    <li key={t.symbol} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                      <Link to={linkHref("stock", t.symbol)} className="min-w-0 break-words font-medium underline-offset-4 hover:text-secondary hover:underline">{shortCompanyName(t.company ?? t.symbol)}</Link>
                      <span className="shrink-0 text-right tabular-nums">
                        <span className="block font-semibold">{shortRupees(t.amount!)}</span>
                        <span className="block text-xs text-muted-foreground">{t.orders === 1 ? "1 order" : `${t.orders} orders`}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </Card>
              <p className="mt-3 text-xs text-muted-foreground">By the value of orders announced with one. Companies that file no values, such as Larsen &amp; Toubro, are not ranked.</p>
            </section>
          )}
        </div>
        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">From companies' structured announcements to NSE, as filed. For information only, not investment advice.</p>
      </div>
    </DataPageShell>
  );
}
