import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { COMPARE_SLUG, MARKET_REGIONS, WORLD_HREF, WORLD_SLUG, marketHref, marketNames, regionMarkets, regionOf, type MarketRegion } from "@/lib/market-pages";
import { deviceTimeZone, marketSlugForZone, regionAnswered, rememberRegionAnswer } from "@/lib/market-region";
import { isPrerender } from "@/lib/prerender";

/** The market the reader's own time zone points to, unless they are on it or have already answered. */
function suggestedMarket(current: string): string | null {
  // The static HTML is built on a server: its time zone is nobody's.
  if (isPrerender()) return null;
  const slug = marketSlugForZone(deviceTimeZone());
  return slug && slug !== current && regionAnswered() !== slug ? slug : null;
}

const chip = (selected: boolean) =>
  `inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-md border px-3 text-sm font-medium transition-colors md:min-h-9 ${
    selected ? "border-secondary bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground hover:border-secondary/50 hover:text-foreground"
  }`;

/** Centres the chosen item in a row that scrolls sideways; on a phone the later regions start out of view. */
function centreChosen(row: Element | null | undefined, chosen: string): void {
  const item = row?.querySelector<HTMLElement>(chosen);
  if (!row || !item) return;
  const offset = item.getBoundingClientRect().left - row.getBoundingClientRect().left;
  row.scrollLeft += offset - (row.clientWidth - item.offsetWidth) / 2;
}

/**
 * Switches between markets: a region, then its markets as links, each its own
 * page. The line above suggests the reader's own market from their device's
 * time zone. It never moves them there by itself, and one answer is remembered.
 */
export default function MarketSwitcher({ current, className = "" }: { current: string; className?: string }) {
  const group = useId();
  const [region, setRegion] = useState<MarketRegion>(() => regionOf(current));
  const [suggested, setSuggested] = useState(() => suggestedMarket(current));
  const answer = () => {
    if (suggested) rememberRegionAnswer(suggested);
    setSuggested(null);
  };
  const regions = useRef<HTMLDivElement>(null);
  const markets = useRef<HTMLElement>(null);
  useEffect(() => {
    centreChosen(regions.current, "[aria-pressed=true]");
    centreChosen(markets.current?.querySelector("ul:not([hidden])"), "[aria-current=page]");
  }, [region]);
  const names = suggested ? marketNames(suggested) : null;

  return (
    <section aria-label="Switch market" className={`rounded-xl border bg-card p-3 sm:p-4 ${className}`}>
      {/* One line of the same height either way, so the suggestion does not push the page down. */}
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2">
        {suggested && names ? (
          <>
            <p className="flex items-center gap-1.5 text-sm" role="status">
              <MapPin className="h-4 w-4 shrink-0 text-secondary" aria-hidden />
              <span>It looks like you're in {names.place}.</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm"><Link to={marketHref(suggested)} onClick={answer}>Switch to {names.label}</Link></Button>
              <Button type="button" size="sm" variant="ghost" onClick={answer}>Stay here</Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Choose a region, then a market.</p>
        )}
      </div>

      <div ref={regions} role="group" aria-label="Region" className={`${segmentTrack} mt-2 w-full sm:w-auto`}>
        {MARKET_REGIONS.map((r) => (
          <Segment key={r.id} group={group} selected={region === r.id} onClick={() => setRegion(r.id)} className="whitespace-nowrap">{r.label}</Segment>
        ))}
      </div>

      <nav ref={markets} aria-label="Markets" className="mt-3">
        {/* Every region stays in the page, hidden, so each market is a link a crawler can follow. */}
        {MARKET_REGIONS.map((r) => (
          <ul key={r.id} hidden={region !== r.id} className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 [&[hidden]]:hidden">
            <li><Link to={WORLD_HREF} aria-current={current === WORLD_SLUG ? "page" : undefined} className={chip(current === WORLD_SLUG)}>World</Link></li>
            <li><Link to={marketHref(COMPARE_SLUG)} aria-current={current === COMPARE_SLUG ? "page" : undefined} className={chip(current === COMPARE_SLUG)}>Compare all</Link></li>
            {regionMarkets(r.id).map((m) => (
              <li key={m.slug}><Link to={m.href} aria-current={current === m.slug ? "page" : undefined} className={chip(current === m.slug)}>{m.label}</Link></li>
            ))}
          </ul>
        ))}
      </nav>
    </section>
  );
}
