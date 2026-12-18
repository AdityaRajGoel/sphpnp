import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { CompanyLogo } from "@/components/CompanyLogo";
import { minimumInvestment } from "@/lib/unlisted-filters";
import { formatSharePrice } from "@/lib/unlisted-format";
import { dealLink } from "@/components/unlisted/unlisted-contact";
import type { UnlistedCompany } from "@/lib/unlisted";

const rupees = (n: number, digits = 2) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: digits })}`;


/** Compact Indian form for a minimum investment: ₹24,950, ₹1.2 lakh, ₹3.4 crore. */
function compactRupees(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toLocaleString("en-IN", { maximumFractionDigits: 1 })} crore`;
  if (n >= 1e5) return `₹${(n / 1e5).toLocaleString("en-IN", { maximumFractionDigits: 1 })} lakh`;
  return rupees(n, 0);
}

/**
 * One unlisted company in the grid: mark, name, sector, estimated price per share, lot,
 * one-lot minimum, and Buy / Sell buttons that open WhatsApp to our desk. The name is the
 * card's link, stretched over the whole card; the buttons sit above it, so no link is nested
 * in another. A company that now trades on NSE shows "Already listed", links to its stock
 * page and has no Buy / Sell.
 */
export function UnlistedCompanyCard({ company: c }: { company: UnlistedCompany }) {
  const listed = c.listedSymbol ?? null;
  const minimum = listed ? null : minimumInvestment(c);
  const href = listed ? `/stock/${encodeURIComponent(listed)}` : `/unlisted-space/${c.slug}`;
  return (
    <div className="group relative flex h-full flex-col gap-2.5 rounded-xl border bg-card p-3 sm:gap-3 sm:p-4 transition-[border-color,box-shadow] hover:border-secondary/60 hover:shadow-sm has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
      <div className="flex items-start gap-3">
        <CompanyLogo name={c.name} symbol={listed ?? `unlisted-${c.slug}`} size="sm" className="hidden min-[400px]:grid" />
        <div className="min-w-0 flex-1">
          <Link to={href} className="line-clamp-2 text-sm font-medium leading-snug outline-none after:absolute after:inset-0 after:rounded-xl group-hover:text-secondary sm:text-base">{c.name}</Link>
          {c.sector && <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.sector}</p>}
        </div>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-secondary" aria-hidden="true" />
      </div>
      <div className="mt-auto flex flex-col gap-1.5 border-t pt-2.5 sm:flex-row sm:items-end sm:justify-between sm:gap-3 sm:pt-3">
        {listed ? (
          <span className="max-w-full truncate rounded-pill border px-2 py-0.5 text-xs font-medium text-muted-foreground">Already listed · {listed}</span>
        ) : c.indicative ? (
          <div>
            <p className="text-[0.6875rem] text-muted-foreground">Estimated price</p>
            <p className="font-mono text-base font-semibold tabular-nums">{formatSharePrice(c.indicative.price)}</p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Price on request</p>
        )}
        {!listed && (c.lotSize || minimum) && (
          <div className="text-xs text-muted-foreground sm:text-right">
            {c.lotSize && <p>Lot {c.lotSize.toLocaleString("en-IN")} shares</p>}
            {minimum !== null && <p>Min. {compactRupees(minimum)}</p>}
          </div>
        )}
      </div>
      {!listed && (
        <div className="relative z-10 space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <a href={dealLink(c.name, "buy")} target="_blank" rel="noopener noreferrer" aria-label={`Buy ${c.name} unlisted shares on WhatsApp`}
              className="inline-flex min-h-9 items-center justify-center rounded-md px-2 text-xs font-semibold bg-gain text-white hover:bg-gain/90 dark:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Buy</a>
            <a href={dealLink(c.name, "sell")} target="_blank" rel="noopener noreferrer" aria-label={`Sell ${c.name} unlisted shares on WhatsApp`}
              className="inline-flex min-h-9 items-center justify-center rounded-md px-2 text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Sell</a>
          </div>
          <p className="text-center text-[0.6875rem] leading-snug text-muted-foreground">Contact for live price and availability</p>
        </div>
      )}
    </div>
  );
}
