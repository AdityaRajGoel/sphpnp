import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DEFAULT_UNLISTED_FILTERS, MINIMUM_BANDS, PRICE_BANDS, SORTS, filterUnlisted, sectorOptions,
  unlistedFiltersFromParams, unlistedFiltersToParams, type UnlistedFilters,
} from "@/lib/unlisted-filters";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useUnlistedCompanies } from "@/hooks/use-unlisted-companies";

/**
 * Every unlisted company with its own page, with its estimated price where one is current:
 * search, sector, price and minimum-investment filters and sorting, all kept in the URL.
 * Live price and availability are by contact, on each company's page.
 */
export default function UnlistedCompanyIndex() {
  const companies = useUnlistedCompanies();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => unlistedFiltersFromParams(params), [params]);
  const all = useMemo(() => companies.data ?? [], [companies.data]);
  const sectors = useMemo(() => sectorOptions(all), [all]);
  const shown = useMemo(() => filterUnlisted(all, filters), [all, filters]);
  const filtered = unlistedFiltersToParams({ ...filters, sort: "az" }).toString() !== "";
  // Filters live in the URL, so a filtered list can be shared; replace keeps Back meaning "leave the page".
  const update = (next: Partial<UnlistedFilters>) => setParams(unlistedFiltersToParams({ ...filters, ...next }), { replace: true, preventScrollReset: true });
  const narrow = "h-10 w-full text-sm sm:w-auto sm:min-w-[11rem]";

  return (
    <section id="companies" aria-labelledby="unlisted-index-h" className="container mx-auto px-4 py-10 md:py-16">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="unlisted-index-h" className="text-h2">All unlisted companies</h2>
          <p className="mt-2 max-w-[60ch] text-muted-foreground">
            Estimated market prices per share. Open a company for its financials, shareholding and price history; contact us for the live price and availability.
          </p>
        </div>
        <div role="search" className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={filters.query} onChange={(e) => update({ query: e.target.value })} placeholder="Search by company or sector" aria-label="Search unlisted companies" className="h-11 pl-9" maxLength={60} />
        </div>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center" aria-label="Filter unlisted companies">
        <Select value={filters.sector || "all"} onValueChange={(v) => update({ sector: v === "all" ? "" : v })}>
          <SelectTrigger className={narrow} aria-label="Sector"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All sectors</SelectItem>{sectors.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filters.price} onValueChange={(v) => update({ price: v as UnlistedFilters["price"] })}>
          <SelectTrigger className={narrow} aria-label="Price per share"><SelectValue /></SelectTrigger>
          <SelectContent>{PRICE_BANDS.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filters.minimum} onValueChange={(v) => update({ minimum: v as UnlistedFilters["minimum"] })}>
          <SelectTrigger className={narrow} aria-label="Minimum investment"><SelectValue /></SelectTrigger>
          <SelectContent>{MINIMUM_BANDS.map((b) => <SelectItem key={b.id} value={b.id}>{b.label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={filters.sort} onValueChange={(v) => update({ sort: v as UnlistedFilters["sort"] })}>
          <SelectTrigger className={narrow} aria-label="Sort"><SelectValue /></SelectTrigger>
          <SelectContent>{SORTS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
        </Select>
        {filtered && (
          <Button variant="ghost" size="sm" className="col-span-2 h-10 justify-self-start sm:col-span-1" onClick={() => update({ ...DEFAULT_UNLISTED_FILTERS, sort: filters.sort })}>
            <X className="size-4" aria-hidden="true" /> Clear filters
          </Button>
        )}
        {!companies.isLoading && <p className="col-span-2 text-xs text-muted-foreground sm:ml-auto" aria-live="polite">{shown.length} of {all.length} companies</p>}
      </div>
      {companies.isLoading ? (
        <LoadingNotice label="Loading companies" />
      ) : companies.isError ? (
        <p className="text-sm text-muted-foreground">The company list did not load. Please try again shortly.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No company matches these filters. Clear a filter, or contact us: we may deal in companies not listed here.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.slug} className="border-b">
              {/* A company that has listed links to its stock page, labelled, with no unlisted price. */}
              <Link to={c.listedSymbol ? `/stock/${encodeURIComponent(c.listedSymbol)}` : `/unlisted-space/${c.slug}`} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium group-hover:text-secondary">{c.name}</span>
                  {c.sector && <span className="block truncate text-xs text-muted-foreground">{c.sector}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {c.listedSymbol
                    ? <span className="rounded-pill border px-2 py-0.5 text-xs font-medium text-muted-foreground">Already listed · {c.listedSymbol}</span>
                    : c.indicative && <span className="font-mono text-sm tabular-nums">₹{c.indicative.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>}
                  <ChevronRight className="size-4 text-muted-foreground group-hover:text-secondary" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
