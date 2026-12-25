import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CompanyLogo } from "@/components/CompanyLogo";
import PeerFiguresTable from "@/components/stock/PeerFiguresTable";
import { loadFigures } from "@/lib/business-peers";
import type { UnlistedCompany } from "@/lib/unlisted";
import { businessOf } from "@/lib/unlisted-business";
import { formatSharePrice } from "@/lib/unlisted-format";

const HOUR = 60 * 60_000;
const NO_SYMBOLS: readonly string[] = [];

/** Who else does what this company does: listed companies with their figures, then the unlisted ones with a page here. */
export default function SameBusiness({ company, companies }: { company: UnlistedCompany; companies: readonly UnlistedCompany[] }) {
  const business = businessOf(company.slug, company.listedSymbol ?? null);
  const symbols = business?.listed ?? NO_SYMBOLS;
  const { data: listed } = useQuery({
    queryKey: ["listed-figures", ...symbols],
    queryFn: () => loadFigures(symbols),
    enabled: symbols.length > 0,
    staleTime: HOUR,
    retry: 1,
  });
  if (!business) return null;
  const others = companies.filter((c) => business.unlisted.includes(c.slug) && !c.listedSymbol);
  const rows = listed ?? [];
  if (rows.length === 0 && others.length === 0) return null;
  return (
    <section aria-labelledby="same-h" className="space-y-3">
      <h2 id="same-h" className="text-h3">Others in {business.label}</h2>
      {rows.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">Listed companies in the same kind of business, largest first. Their size and results can be very different from {company.name}'s.</p>
          <PeerFiguresTable rows={rows} caption={`Listed companies in ${business.label}`} />
          <p className="text-xs text-muted-foreground">Prices are the last close. Shown for context, not as a comparison of value.</p>
        </>
      )}
      {others.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Unlisted companies</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {others.map((c) => (
              <li key={c.slug}>
                <Link to={`/unlisted-space/${c.slug}`} className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2 hover:border-secondary/60">
                  <CompanyLogo name={c.name} fallbackSymbol={`unlisted-${c.slug}`} size="sm" />
                  <span className="min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{c.name}</span>
                  {c.indicative && <span className="shrink-0 text-right text-xs text-muted-foreground">Est. <span className="font-mono text-sm tabular-nums text-foreground">{formatSharePrice(c.indicative.price)}</span></span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
