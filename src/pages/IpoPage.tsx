import { useEffect, useMemo, useState } from "react";
import { IpoLogo } from "@/components/CompanyLogo";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, CalendarDays, ExternalLink, LayoutGrid, Rocket, Table2 } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead, { ogImageFor } from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import ScrollProgress from "@/components/ScrollProgress";
import WhatsAppButton from "@/components/WhatsAppButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import IPOFilterBar from "@/components/ipo/IPOFilterBar";
import IPOTable from "@/components/ipo/IPOTable";
import IPOCompareBar from "@/components/ipo/IPOCompareBar";
import IPOCompareDialog from "@/components/ipo/IPOCompareDialog";
import IpoMarketStats from "@/components/ipo/IpoMarketStats";
import StockTicker from "@/components/StockTicker";
import PageHeader, { HeaderStat } from "@/components/PageHeader";
import { istToday } from "@/lib/market-data";
import { formatGmp, formatGmpPercent, formatMinInvestment, formatRupees, formatSubscription, getIpos, gmpPercent, type Ipo } from "@/lib/ipo";
import GmpNotice, { GmpAdvisoryDialog, GmpNote } from "@/components/ipo/GmpNotice";
import IpoTimeline from "@/components/ipo/IpoTimeline";
import {
  compareSlugsToParam,
  filterIpos,
  ipoFiltersFromSearchParams,
  ipoFiltersToSearchParams,
  MAX_COMPARE,
  parseCompareSlugs,
  sortIpos,
  toggleCompareSlug,
  type IpoFilters,
  type SortDir,
  type SortKey,
} from "@/lib/ipo-filters";

/**
 * Lifecycle order - open issues first, recent listings newest first - rather
 * than open_date ascending, which put issues from April at the top of the page.
 */
const DEFAULT_SORT: SortKey = "status";

/** Cards shown at first and added per "Show more"; the rest stay in the HTML, hidden. */
const BATCH = 12;

const statusLabel: Record<Ipo["status"], string> = { upcoming: "Upcoming", open: "Open now", closed: "Closed", listed: "Listed" };
type ViewMode = "cards" | "table";

export default function IpoPage() {
  const [ipos, setIpos] = useState<Ipo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<IpoFilters>(() => ipoFiltersFromSearchParams(searchParams));
  const [view, setView] = useState<ViewMode>(searchParams.get("view") === "table" ? "table" : "cards");
  const [sortKey, setSortKey] = useState<SortKey>((searchParams.get("sort") as SortKey) || DEFAULT_SORT);
  const [sortDir, setSortDir] = useState<SortDir>(searchParams.get("dir") === "desc" ? "desc" : "asc");
  const [compareSlugs, setCompareSlugs] = useState<string[]>(() => parseCompareSlugs(searchParams.get("compare")));
  const [compareOpen, setCompareOpen] = useState(false);
  const [limit, setLimit] = useState(BATCH);

  useEffect(() => { getIpos().then(setIpos).catch((e: Error) => setError(e.message)).finally(() => setLoading(false)); }, []);

  // Filters, view and comparison state all live in the URL — a filtered,
  // sorted or compared view is a link a visitor can share.
  useEffect(() => {
    const params = ipoFiltersToSearchParams(filters);
    if (view !== "cards") params.set("view", view); else params.delete("view");
    if (sortKey !== DEFAULT_SORT) params.set("sort", sortKey); else params.delete("sort");
    if (sortDir !== "asc") params.set("dir", sortDir); else params.delete("dir");
    const compareParam = compareSlugsToParam(compareSlugs);
    if (compareParam) params.set("compare", compareParam); else params.delete("compare");
    setSearchParams(params, { replace: true });
  }, [filters, view, sortKey, sortDir, compareSlugs, setSearchParams]);

  const filtered = useMemo(() => filterIpos(ipos, filters), [ipos, filters]);
  const sorted = useMemo(() => sortIpos(filtered, sortKey, sortDir), [filtered, sortKey, sortDir]);
  const statusCounts = useMemo(() => {
    const counts: Partial<Record<Ipo["status"], number>> = {};
    for (const ipo of ipos) counts[ipo.status] = (counts[ipo.status] ?? 0) + 1;
    return counts;
  }, [ipos]);

  const compareIpos = useMemo(
    () => compareSlugs.map((slug) => ipos.find((ipo) => ipo.slug === slug)).filter((ipo): ipo is Ipo => Boolean(ipo)),
    [compareSlugs, ipos],
  );

  const toggleCompare = (slug: string) => setCompareSlugs((current) => toggleCompareSlug(current, slug));
  const handleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  };

  return <PageTransition>
    <ScrollProgress /><SEOHead ogImage={ogImageFor("ipo")} title="IPO Tracker: Dates, Subscription & Listing Gains" description="Mainboard and SME IPO dates, price bands, lot sizes, subscription, issue breakdown, financials and listing gains. Information only, not advice." breadcrumbs={[{ name: "Home", url: "/" }, { name: "IPO Tracker" }]} />
    <Header />
    <StockTicker />
    <main>
      <section className="container mx-auto px-4 max-w-7xl pt-4 md:pt-6 pb-28">
        <PageHeader
          className="mb-6"
          eyebrow={<><Rocket className="h-3.5 w-3.5" aria-hidden="true" /> IPO Central</>}
          title="IPO decisions, grounded in the details."
          description="Issue dates, price bands, subscription, the issue breakdown and the company's financials—not a recommendation to apply, buy or sell."
        >
          {/* The firm's online application, moved here from the header's Services menu. */}
          <Button asChild size="sm" className="h-9 bg-secondary text-secondary-foreground hover:bg-secondary/90">
            <Link to="/apps">How to apply in your app</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="h-9">
            <Link to="/ipo-pipeline">See the IPO pipeline <ArrowRight aria-hidden="true" /></Link>
          </Button>
          <HeaderStat label="Apply in minutes" value="UPI mandate · ASBA" />
        </PageHeader>
        <GmpNotice />
        <GmpAdvisoryDialog />

        {!loading && !error && <div className="mt-10"><IpoMarketStats ipos={ipos} today={istToday()} /></div>}

        <div className="flex flex-wrap items-center justify-between gap-3 mt-10 mb-4">
          <div><h2 className="text-h3">IPO calendar</h2><p className="text-sm text-muted-foreground mt-1">Mainboard and SME issues tracked by our scheduled data service. Select up to {MAX_COMPARE} to compare side by side.</p></div>
          <div className="flex items-center gap-1 rounded-lg p-1 bg-card">
            <button onClick={() => setView("cards")} aria-pressed={view === "cards"} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${view === "cards" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}><LayoutGrid className="w-3.5 h-3.5" />Cards</button>
            <button onClick={() => setView("table")} aria-pressed={view === "table"} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${view === "table" ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}><Table2 className="w-3.5 h-3.5" />Table</button>
          </div>
        </div>

        <IPOFilterBar filters={filters} onChange={setFilters} counts={statusCounts} />

        {/* The prerender waits for "ready" before capturing - see scripts/lib/ipo-routes.mjs. */}
        <div className="mt-6" data-ipo-state={loading ? "loading" : error ? "error" : "ready"}>
          {loading ? (
            <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading IPOs" slowHint="Fetching subscription, GMP and listing data for every issue." /><div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">{[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-56 animate-pulse rounded-xl bg-muted" />)}</div></div>
          ) : error ? (
            <Card><CardContent className="p-6 text-sm text-muted-foreground">{error}. Please try again shortly.</CardContent></Card>
          ) : ipos.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No IPOs are published yet. The next scheduled sync will populate the calendar.</CardContent></Card>
          ) : sorted.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-muted-foreground">No IPOs match these filters. Try widening the status, board or GMP band.</CardContent></Card>
          ) : view === "table" ? (
            <IPOTable ipos={sorted.slice(0, limit)} sortKey={sortKey} sortDir={sortDir} onSort={handleSort} compareSlugs={compareSlugs} onToggleCompare={toggleCompare} />
          ) : (
            // Every card is rendered and those past the limit are only hidden, so the
            // prerendered page still links to each IPO's own page.
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{sorted.map((ipo, i) => (
              <IpoCard key={ipo.id} hidden={i >= limit} ipo={ipo} selected={compareSlugs.includes(ipo.slug)} compareDisabled={!compareSlugs.includes(ipo.slug) && compareSlugs.length >= MAX_COMPARE} onToggleCompare={() => toggleCompare(ipo.slug)} />
            ))}</div>
          )}
          {!loading && !error && sorted.length > limit && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <p className="text-xs text-muted-foreground" aria-live="polite">Showing {limit} of {sorted.length}</p>
              <Button variant="outline" size="sm" onClick={() => setLimit((n) => n + BATCH)}>Show {Math.min(BATCH, sorted.length - limit)} more</Button>
            </div>
          )}
        </div>
        <IpoTimeline />
      </section>
    </main>
    <IPOCompareBar count={compareIpos.length} onCompare={() => setCompareOpen(true)} onClear={() => setCompareSlugs([])} />
    <IPOCompareDialog open={compareOpen} onOpenChange={setCompareOpen} ipos={compareIpos} onRemove={toggleCompare} />
    <WhatsAppButton /><Footer />
  </PageTransition>;
}

type IpoCardProps = { ipo: Ipo; hidden: boolean; selected: boolean; compareDisabled: boolean; onToggleCompare: () => void };

function IpoCard({ ipo, hidden, selected, compareDisabled, onToggleCompare }: IpoCardProps) {
  const gmpPct = gmpPercent(ipo);
  const min = formatMinInvestment(ipo)?.amount;
  const subscribed = formatSubscription(ipo.subscription_total);
  const listed = ipo.status === "listed" && ipo.listing_price !== null;
  return <Card hidden={hidden} className="h-full border-border/70 transition-[border-color,box-shadow] hover:border-secondary/50 relative">
    {/* Absolutely placed so the checkbox is not inside the card's link; lined up with the badge row. */}
    <label
      className={`absolute top-4 right-4 md:top-5 md:right-5 z-10 flex h-6 items-center gap-1.5 text-xs font-semibold text-muted-foreground ${compareDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
      onClick={(e) => { e.preventDefault(); if (!compareDisabled) onToggleCompare(); }}
    >
      <Checkbox checked={selected} disabled={compareDisabled} aria-label={`Add ${ipo.name} to comparison`} tabIndex={-1} />
      Compare
    </label>
    <Link to={`/ipo/${ipo.slug}`} className="group block"><CardContent className="p-4 md:p-5">
      <div className="flex h-6 items-center gap-2 pr-24"><Badge variant="outline">{ipo.type}</Badge><span className="text-xs font-semibold text-muted-foreground truncate">{statusLabel[ipo.status]}</span></div>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3"><IpoLogo slug={ipo.slug} name={ipo.name} size="sm" /><h3 className="font-heading text-lg md:text-h3 leading-snug group-hover:text-secondary transition-colors break-words min-w-0">{ipo.name}</h3></div>
        <ArrowRight className="w-5 h-5 mt-1 text-muted-foreground group-hover:text-secondary group-hover:translate-x-1 transition-[color,transform] shrink-0" aria-hidden="true" />
      </div>
      <dl className="grid grid-cols-3 gap-x-3 gap-y-4 mt-5 text-sm">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Price band</dt><dd className="font-semibold mt-1 break-words">{ipo.price}</dd></div>
        {/* Neutral ink: GMP is an unofficial indication, not a verdict. The card is a link, so the note is plain text. */}
        {/* Once listed, the real listing price replaces the grey-market guess. */}
        {listed ? (
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Listing price</dt><dd className="font-semibold mt-1">{formatRupees(ipo.listing_price, 2)}{ipo.listing_gain_pct !== null && <span className="block sm:inline sm:ml-1 text-xs font-medium">({ipo.listing_gain_pct >= 0 ? "+" : ""}{ipo.listing_gain_pct.toFixed(1)}%)</span>}</dd></div>
        ) : (
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">GMP (unofficial)</dt><dd className="font-semibold mt-1">{formatGmp(ipo.gmp)}{gmpPct !== null && <span className="block sm:inline sm:ml-1 text-xs font-medium">({formatGmpPercent(gmpPct)})</span>}</dd></div>
        )}
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Subscribed</dt><dd className="font-semibold mt-1">{subscribed ?? <span className="text-muted-foreground font-normal text-xs">{ipo.status === "upcoming" ? "Opens soon" : "Not yet reported"}</span>}</dd></div>
        {!listed && <div className="col-span-3 -mt-3"><GmpNote linked={false} /></div>}
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Min. investment</dt><dd className="font-semibold mt-1">{min ?? <span className="text-muted-foreground font-normal text-xs">Not yet published</span>}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Lot size</dt><dd className="font-semibold mt-1">{ipo.lot_size === null ? <span className="text-muted-foreground font-normal text-xs">Not disclosed</span> : `${ipo.lot_size.toLocaleString("en-IN")} shares`}</dd></div>
        <div className="col-span-3 flex items-center gap-2 text-muted-foreground text-xs sm:text-sm"><CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />{ipo.date}</div>
      </dl>
    </CardContent></Link>
  </Card>;
}

