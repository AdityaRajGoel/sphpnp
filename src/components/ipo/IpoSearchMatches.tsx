import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Rocket } from "lucide-react";
import { formatRupees, getIpos } from "@/lib/ipo";
import { IPO_SEARCH_MIN_LENGTH, ipoSearchResults } from "@/lib/ipo-filters";

const STATUS: Record<string, string> = { open: "Open now", upcoming: "Upcoming", closed: "Closed", listed: "Listed" };

/**
 * IPOs matching a search typed somewhere else (the stock screener): a company that is
 * still in its IPO is not in the stock list yet, so without this the search came up empty.
 * The IPO list loads only once two letters are typed.
 */
export default function IpoSearchMatches({ query }: { query: string }) {
  const active = query.trim().length >= IPO_SEARCH_MIN_LENGTH;
  const ipos = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000, enabled: active });
  const matches = active && ipos.data ? ipoSearchResults(ipos.data, query) : [];
  if (matches.length === 0) return null;

  return (
    <section aria-label="IPOs matching your search" className="mb-4 rounded-xl border bg-card p-3 md:p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><Rocket className="size-4 text-muted-foreground" aria-hidden="true" /> IPOs</p>
        <Link to={`/ipo?q=${encodeURIComponent(query.trim())}`} className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-secondary hover:underline">
          All IPO results <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul className="divide-y">
        {matches.map((ipo) => (
          <li key={ipo.slug}>
            <Link to={`/ipo/${ipo.slug}`} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:text-secondary">
              <span className="min-w-0 truncate font-medium">{ipo.name}</span>
              <span className="shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                {STATUS[ipo.status]} · {ipo.status === "listed" && ipo.listing_price !== null ? `listed at ${formatRupees(ipo.listing_price, 2)}` : ipo.price}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
