import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import DownloadCsv from "@/components/DownloadCsv";
import LinkChips from "@/components/filings/LinkChips";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { CATEGORY_LABEL } from "@/lib/announcement-category";
import { dayHeading, istDay, istStamp, istTime } from "@/lib/ist";
import { isPrerender } from "@/lib/prerender";
import {
  DEFAULT_FILTERS, filtersFromParams, HUB_MAX_PAGE, HUB_PAGE_SIZE, loadHub, SOURCE_FULL, SOURCE_NAME,
  type HubFilters, type HubItem, type HubPeriod, type HubSource, type HubType,
  totalLabel,
} from "@/lib/updates-hub";

const SEARCH_DEBOUNCE_MS = 300;
const STALE_MS = 5 * 60_000;
const CRUMBS = [{ name: "Home", url: "/" }, { name: "Updates" }];

const FAQ_ITEMS = [
  { q: "Where do these updates come from?", a: "Company filings come from NSE's and BSE's own announcement feeds. Regulator notices come from the Reserve Bank of India's press-release and notification feeds, SEBI's RSS feed of orders, circulars and press releases, and NSE's circulars. Every row names its source and links to the original document." },
  { q: "Why is there no news from newspapers or news sites?", a: "This page lists official notices only. Publishers' feeds are licensed for personal reading, so headlines from the financial press appear only on a stock's own page, as headline, publisher and link." },
  { q: "What does \"also on BSE\" mean?", a: "When NSE and BSE both carry the same kind of filing for the same company on the same day (results, a call, a presentation or a board meeting), the two are shown as one row with a link to each." },
  { q: "Why are some notices hidden?", a: "Routine paperwork such as lost share certificates, newspaper copies and trading-window notices is hidden by default so it does not bury the rest. Switch \"Include routine notices\" on to see it." },
  { q: "Does Rajat Finance comment on these notices?", a: "No. The page reports what each body published, with a link. A subject line is not a summary of the document and nothing here is advice." },
];

const PERIODS: { id: HubPeriod; label: string }[] = [{ id: "today", label: "Today" }, { id: "7d", label: "Last 7 days" }, { id: "30d", label: "Last 30 days" }, { id: "all", label: "All stored" }];
const KINDS: HubType[] = ["results", "concall", "presentation", "board", "action", "insider", "rating", "other"];
const SELECT = "h-11 rounded-md border border-input bg-background px-3 text-sm md:h-10";

function Field({ label, htmlFor, children, className = "" }: { label: string; htmlFor: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function Row({ item }: { item: HubItem }) {
  return (
    <li className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[4.25rem_minmax(0,1fr)_auto] sm:items-start">
      <time dateTime={item.at} title={istStamp(item.at)} className="text-xs tabular-nums text-muted-foreground sm:pt-0.5">{istTime(item.at)} IST</time>
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span title={SOURCE_FULL[item.source]} className="shrink-0 rounded-full bg-secondary/10 px-2 py-0.5 text-xs font-semibold text-secondary">{SOURCE_NAME[item.source]}</span>
          {item.symbol && <Link to={`/stock/${encodeURIComponent(item.symbol)}`} className="touch-hit shrink-0 text-xs font-semibold underline-offset-2 hover:underline">{item.symbol}</Link>}
          <span className="min-w-0 break-words text-sm font-medium">{item.title}</span>
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span className="rounded-full bg-muted px-2 py-0.5 font-semibold text-foreground/80">{item.tag}</span>
          {item.alsoOn.length > 0 && <span>also on {item.alsoOn.map((s) => SOURCE_NAME[s]).join(", ")}</span>}
          {item.company && <span>{item.company}</span>}
        </p>
      </div>
      <LinkChips links={item.links} subject={item.title} />
    </li>
  );
}

/** /updates: official notices from the exchanges and regulators in one place, each linking to its original. */
export default function UpdatesPage() {
  const live = !isPrerender();
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const [term, setTerm] = useState(filters.q);
  const [stock, setStock] = useState(filters.stock);
  const group = useId();

  const update = (patch: Partial<Record<keyof HubFilters, string | null>>) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (!("page" in patch)) next.delete("page");
      return next;
    }, { replace: true });

  useEffect(() => {
    if (term.trim() === filters.q.trim() && stock.trim().toUpperCase() === filters.stock) return;
    const id = setTimeout(() => update({ q: term.trim() || null, stock: stock.trim().toUpperCase() || null }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
    // update only reads setParams, which is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, stock, filters.q, filters.stock]);

  const key = JSON.stringify(filters);
  const query = useQuery({ queryKey: ["updates-hub", key], queryFn: () => loadHub(filters), placeholderData: keepPreviousData, staleTime: STALE_MS, enabled: live });
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const lastPage = Math.min(HUB_MAX_PAGE, Math.max(0, Math.ceil(total / HUB_PAGE_SIZE) - 1));
  const filtered = filters.type !== "all" || filters.source !== "all" || !!filters.stock || !!filters.q || filters.period !== DEFAULT_FILTERS.period;
  const days = items.reduce<{ day: string; rows: HubItem[] }[]>((acc, i) => {
    const day = istDay(i.at);
    const last = acc[acc.length - 1];
    if (last?.day === day) last.rows.push(i);
    else acc.push({ day, rows: [i] });
    return acc;
  }, []);
  const newest = items.length > 0 && filters.page === 0 ? items[0].at : null;
  const typeIsFilings = filters.type !== "regulators";

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Updates: Exchange Filings and Regulator Notices"
        description="Company filings from NSE and BSE and notices from SEBI, RBI and NSE in one feed: results, concalls, board meetings and orders, each linking to the source."
        breadcrumbs={CRUMBS}
        faqItems={FAQ_ITEMS.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={CRUMBS} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={!live || query.isPending ? "loading" : "ready"}>
        <PageHeader eyebrow="Official notices" title="Updates" description="What the exchanges, SEBI and the RBI have published, newest first. Every row names its source and links to the original; links open in a new tab.">
          <Button asChild variant="outline" size="sm"><Link to="/regulatory-updates">Regulatory updates</Link></Button>
        </PageHeader>

        <div className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Show</span>
            <div role="group" aria-label="Show" className={segmentTrack}>
              {([["all", "All"], ["filings", "Company filings"], ["regulators", "Regulators"]] as const).map(([id, label]) => (
                <Segment key={id} group={group} selected={filters.type === id || (id === "filings" && KINDS.includes(filters.type))} onClick={() => update({ type: id === "all" ? null : id })}>{label}</Segment>
              ))}
            </div>
          </div>
          {typeIsFilings && (
            <Field label="Filing type" htmlFor="hub-kind">
              <select id="hub-kind" className={SELECT} value={KINDS.includes(filters.type) ? filters.type : ""} onChange={(e) => update({ type: e.target.value || "filings" })}>
                <option value="">All filings</option>
                {KINDS.map((k) => <option key={k} value={k}>{CATEGORY_LABEL[k as Exclude<HubType, "all" | "filings" | "regulators">]}</option>)}
              </select>
            </Field>
          )}
          <Field label="Source" htmlFor="hub-source">
            <select id="hub-source" className={SELECT} value={filters.source} onChange={(e) => update({ source: e.target.value === "all" ? null : e.target.value })}>
              <option value="all">All sources</option>
              {(["nse", "bse", "sebi", "rbi"] as HubSource[]).map((s) => <option key={s} value={s}>{SOURCE_NAME[s]}</option>)}
            </select>
          </Field>
          <Field label="Period" htmlFor="hub-period">
            <select id="hub-period" className={SELECT} value={filters.period} onChange={(e) => update({ period: e.target.value === DEFAULT_FILTERS.period ? null : e.target.value })}>
              {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </Field>
          <Field label="Stock symbol" htmlFor="hub-stock" className="w-36">
            <Input id="hub-stock" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="e.g. RELIANCE" maxLength={20} autoComplete="off" autoCapitalize="characters" className="h-11 md:h-10" />
          </Field>
          <Field label="Search titles" htmlFor="hub-search" className="w-full sm:w-64">
            <Input id="hub-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. dividend, order" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
          </Field>
          {typeIsFilings && (
            <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground md:min-h-10">
              <Switch checked={filters.routine} onCheckedChange={(v) => update({ routine: v ? "1" : null })} aria-label="Include routine notices" />
              Include routine notices
            </label>
          )}
        </div>

        <section aria-labelledby="updates-heading" className="mt-6">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="updates-heading" className="font-heading text-base font-semibold">
              Feed{total > 0 && <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{totalLabel(total)} {filtered ? "match" : "stored"}</span>}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {newest && <span className="text-xs text-muted-foreground">Newest item {istTime(newest)} IST</span>}
              <Button variant="outline" size="sm" className="h-11 md:h-9" onClick={() => void query.refetch()} disabled={!live || query.isFetching}>
                <RefreshCw className={`h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} aria-hidden="true" /><span className="ml-1.5">Refresh</span>
              </Button>
              <DownloadCsv
                rows={items} filename="rajat-finance-updates"
                columns={[
                  { header: "Time (IST)", value: (r) => `${istDay(r.at)} ${istTime(r.at)}` }, { header: "Source", value: (r) => SOURCE_NAME[r.source] },
                  { header: "Symbol", value: (r) => r.symbol }, { header: "Type", value: (r) => r.tag }, { header: "Title", value: (r) => r.title },
                  { header: "Link", value: (r) => r.links[0]?.url },
                ]}
              />
            </div>
          </div>
          {!live || query.isPending ? (
            <div className="space-y-3" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : query.isError ? (
            <p role="alert" className="rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">The updates could not be loaded. Try Refresh in a moment.</p>
          ) : items.length === 0 ? (
            <EmptyState text={filtered ? "Nothing matches these filters. Try a longer period, or clear the stock or search box." : "No updates stored yet. They appear after the first collection."} />
          ) : (
            <div className="rounded-lg bg-card px-4" aria-live="polite">
              {query.data?.failed.length ? <p role="status" className="pt-3 text-xs text-muted-foreground">Some sources could not be loaded just now ({query.data.failed.map((s) => (s === "sebi" ? "regulators" : SOURCE_NAME[s])).join(", ")}), so this list may be missing items.</p> : null}
              {days.map(({ day, rows }) => (
                <div key={day} className="border-t border-border first:border-t-0">
                  <h3 className="pt-4 text-sm font-semibold">{dayHeading(day)}</h3>
                  <ul className="divide-y divide-border/40">{rows.map((r) => <Row key={r.key} item={r} />)}</ul>
                </div>
              ))}
            </div>
          )}
          {lastPage > 0 && (
            <nav aria-label="Pages" className="mt-3 flex items-center justify-between text-sm">
              <Button variant="outline" size="sm" className="h-11 md:h-9" disabled={filters.page === 0} onClick={() => update({ page: filters.page - 1 ? String(filters.page - 1) : null })}>Newer</Button>
              <span className="tabular-nums text-muted-foreground">Page {filters.page + 1} of {lastPage + 1}</span>
              <Button variant="outline" size="sm" className="h-11 md:h-9" disabled={filters.page >= lastPage} onClick={() => update({ page: String(filters.page + 1) })}>Older</Button>
            </nav>
          )}
          {total > (HUB_MAX_PAGE + 1) * HUB_PAGE_SIZE && <p className="mt-2 text-xs text-muted-foreground">Older items are reachable by narrowing the period, source or stock.</p>}
        </section>
      </main>
      <FAQ title="Updates: common questions" subtitle="About the notices on this page." items={FAQ_ITEMS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
