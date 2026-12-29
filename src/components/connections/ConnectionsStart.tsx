import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { shortCompanyName } from "@/lib/company-links";
import { startCompanies, stepPath, type Names } from "@/lib/connections";
import { loadLinkPairs } from "@/lib/connections-data";

const SHOWN = 12;
const STALE_MS = 6 * 60 * 60_000;

/** Before a company is chosen: the ones with the most recorded links, counted from the filings. */
export default function ConnectionsStart({ names }: { names: Names | undefined }) {
  const { data, isError } = useQuery({ queryKey: ["connection-pairs"], queryFn: loadLinkPairs, staleTime: STALE_MS });
  if (isError) return null;
  const start = data && names ? startCompanies(data.filter((r) => names.bySymbol.has(r.filer)), SHOWN) : null;
  return (
    <section aria-labelledby="start" className="mt-10">
      <SectionHeader compact id="start" title="Companies with many recorded links" className="mb-3"
        description="Counted from related-party filings: how many other companies on this site appear in dealings with each one. No two shown here name each other in those filings." />
      {!start ? <Skeleton className="h-[51rem] w-full sm:h-[25rem] lg:h-52" /> : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {start.map((c) => (
            <li key={c.symbol}>
              <Card className="h-full p-0">
                <Link to={stepPath(c.symbol, [])} className="flex h-full min-h-14 flex-col justify-center px-4 py-3 text-sm hover:bg-muted/40">
                  <span translate="no" className="font-semibold">{shortCompanyName(names!.bySymbol.get(c.symbol) ?? c.symbol)}</span>
                  <span className="text-xs text-muted-foreground">{`${c.links} linked companies in filings`}</span>
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
