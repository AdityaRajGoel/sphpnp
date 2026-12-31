import { useMemo } from "react";
import { Link } from "react-router-dom";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fullDate } from "@/components/sectors/format";
import type { SectorPair } from "@/data/sector-pairs";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { signedPercent } from "@/lib/format-market";
import { listSlug } from "@/lib/market-lists";
import { indianMedians, pairsForWorld, rowsOfSector } from "@/lib/sector-pairs";

function Block({ pairs }: { pairs: SectorPair[] }) {
  const universe = useScreenerUniverse();
  const sectors = useMemo(() => pairs.map((p) => ({ name: p.india, ...indianMedians(rowsOfSector(universe.data?.values() ?? [], p.india)) })).filter((s) => s.companies > 0), [pairs, universe.data]);
  const pricedOn = sectors.map((s) => s.pricedOn).filter((d): d is string => d !== null).sort().at(-1);
  return (
    <section aria-labelledby="in-india" className="mt-12 scroll-mt-28">
      <SectionHeading id="in-india" title="This sector in India" subtitle="The middle company of the matching Indian sectors on NSE." />
      {/* Height held: the cards sit in one row from tablets up, one under another on phones. */}
      <div className={`mt-4 min-h-44 ${pairs.length > 2 ? "max-md:min-h-[33rem]" : pairs.length > 1 ? "max-md:min-h-[22rem]" : ""}`}>
        {universe.isPending ? <Skeleton className="h-40 w-full" /> : sectors.length === 0 ? (
          <Card className="p-4 text-sm text-muted-foreground">The Indian figures could not be loaded. Please try again shortly.</Card>
        ) : (
          <ul className="grid gap-3 md:grid-cols-3">
            {sectors.map((s) => (
              <li key={s.name}>
                <Card className="p-4 text-sm">
                  <Link to={`/sectors/${listSlug(s.name)}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4 hover:text-secondary">{`${s.name} in India`}</Link>
                  <dl className="space-y-1">
                    {[
                      ["Middle P/E", s.pe === null ? "Not held" : s.pe.toFixed(1)],
                      ["Middle price change in a year", s.year === null ? "Not held" : signedPercent(s.year, 1)],
                      ["Middle dividend yield", s.dividendYield === null ? "Not held" : `${s.dividendYield.toFixed(2)}%`],
                      ["Companies", String(s.companies)],
                    ].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
                  </dl>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
      {pricedOn && <p className="mt-2 text-xs text-muted-foreground">{`Indian companies we track, prices as of ${fullDate(pricedOn)}. Price changes are in rupees.`}</p>}
    </section>
  );
}

/** On a world sector page: the way back to India. Nothing for sectors with no honest match. */
export default function SectorInIndia({ sector }: { sector: string }) {
  const pairs = useMemo(() => pairsForWorld(sector), [sector]);
  return pairs.length ? <Block pairs={pairs} /> : null;
}
