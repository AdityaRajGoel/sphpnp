import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import { MARKET_REGIONS, marketHref, marketNames, regionMarkets } from "@/lib/market-pages";
import { deviceTimeZone, marketSlugForZone, regionAnswered, rememberRegionAnswer } from "@/lib/market-region";
import { isPrerender } from "@/lib/prerender";
import { signed, signedTone } from "@/lib/world-instruments";
import { marketBreadths } from "@/lib/world-stocks";

/** A long region beside a short one, so that two rows fill the page. */
const ORDER = ["asia", "americas", "europe", "mea", "assets"];
const REGIONS = ORDER.flatMap((id) => MARKET_REGIONS.filter((r) => r.id === id));

/** The market the reader's own time zone points to, unless they have already answered. */
function suggestedMarket(): string | null {
  // The static HTML is built on a server: its time zone is nobody's.
  if (isPrerender()) return null;
  const slug = marketSlugForZone(deviceTimeZone());
  return slug && regionAnswered() !== slug ? slug : null;
}

/** One line of the same height either way, so the suggestion does not push the page down. It never moves anyone by itself. */
function RegionHint() {
  const [suggested, setSuggested] = useState(suggestedMarket);
  const names = suggested ? marketNames(suggested) : null;
  const answer = () => {
    if (suggested) rememberRegionAnswer(suggested);
    setSuggested(null);
  };
  return (
    <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
      {suggested && names ? (
        <>
          <p className="flex items-center gap-1.5 text-sm" role="status"><MapPin className="h-4 w-4 shrink-0 text-secondary" aria-hidden /><span>It looks like you're in {names.place}.</span></p>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm"><Link to={marketHref(suggested)} onClick={answer}>Go to {names.label}</Link></Button>
            <Button type="button" size="sm" variant="ghost" onClick={answer}>Stay here</Button>
          </div>
        </>
      ) : <p className="text-sm text-muted-foreground">Open one for its companies, movers, sectors, results dates and economy.</p>}
    </div>
  );
}

/** Every market the site covers, by region, each a link to its own pages. */
export default function MarketDirectory() {
  const { data } = useQuery({ queryKey: ["world-breadth", "all"], queryFn: marketBreadths, staleTime: 60 * 60_000 });
  const lines = new Map((data ?? []).map((l) => [l.market, l]));
  return (
    <section aria-labelledby="markets" className="scroll-mt-28">
      <SectionHeading id="markets" title="Markets" />
      <RegionHint />
      <div className="mt-2 grid grid-flow-row-dense gap-4 md:grid-cols-2 xl:grid-cols-12">
        {REGIONS.map((r) => {
          const markets = regionMarkets(r.id);
          const twoColumns = markets.length > 8;
          return (
            <Card key={r.id} className={`p-4 ${twoColumns ? "md:col-span-2 xl:col-span-7" : "xl:col-span-5 last:xl:col-span-12 last:md:col-span-2"}`}>
              <h3 className="text-sm font-semibold text-muted-foreground">{r.label}</h3>
              <ul className={`mt-2 gap-x-8 ${twoColumns ? "sm:columns-2" : ""} ${r.id === "assets" ? "sm:grid sm:grid-cols-2 xl:grid-cols-4" : ""}`}>
                {markets.map((m) => {
                  const line = lines.get(m.slug);
                  return (
                    <li key={m.slug} className="break-inside-avoid border-t">
                      <Link to={m.href} className="group flex min-h-11 items-center justify-between gap-3 text-sm md:min-h-9">
                        <span className="font-medium underline-offset-4 group-hover:text-secondary group-hover:underline">{m.label}</span>
                        {line && line.companies > 20 && <span className={`tabular-nums ${signedTone(line.day)}`}>{signed(line.day, "%", 2)}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">The figure beside a country is how its companies moved in the last session, each counted by its size.</p>
    </section>
  );
}
