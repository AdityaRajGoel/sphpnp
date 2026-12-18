import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useUnlistedCompanies } from "@/hooks/use-unlisted-companies";

/**
 * Every unlisted company with its own page, A to Z, with its indicative price where one is
 * current. Live price and availability are by contact, on each company's page.
 */
export default function UnlistedCompanyIndex() {
  const companies = useUnlistedCompanies();
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (companies.data ?? []).filter((c) => !q || c.name.toLowerCase().includes(q) || (c.sector ?? "").toLowerCase().includes(q));
  }, [companies.data, query]);

  return (
    <section id="companies" aria-labelledby="unlisted-index-h" className="container mx-auto px-4 py-10 md:py-16">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 id="unlisted-index-h" className="text-h2">All unlisted companies</h2>
          <p className="mt-2 max-w-[60ch] text-muted-foreground">
            Indicative prices per share. Open a company for its financials, shareholding and price history; contact us for the live price and availability.
          </p>
        </div>
        <div role="search" className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search companies" aria-label="Search unlisted companies" className="h-11 pl-9" maxLength={60} />
        </div>
      </div>
      {companies.isLoading ? (
        <LoadingNotice label="Loading companies" />
      ) : companies.isError ? (
        <p className="text-sm text-muted-foreground">The company list did not load. Please try again shortly.</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">No company matches “{query}”.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((c) => (
            <li key={c.slug} className="border-b">
              <Link to={`/unlisted-space/${c.slug}`} className="group flex min-h-12 items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium group-hover:text-secondary">{c.name}</span>
                  {c.sector && <span className="block truncate text-xs text-muted-foreground">{c.sector}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {c.indicative && <span className="font-mono text-sm tabular-nums">₹{c.indicative.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>}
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
