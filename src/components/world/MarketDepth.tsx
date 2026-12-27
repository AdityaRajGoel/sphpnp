import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import CompanyFacts, { LONG_RUN, VALUATION } from "@/components/world/CompanyFacts";
import { instrumentPath, marketItems, type Market } from "@/lib/market-pages";
import { getLongRows } from "@/lib/world-instruments";

const EVERY_SECTOR = "";

/** What a table of ten-year returns can hold: anything with a price in money. */
const priced = (market: Market) => marketItems(market).filter((i) => (i.kind ?? "price") === "price" && instrumentPath(i.symbol));

/** A market's companies side by side on valuation and long-run returns, by sector; coins and commodities on returns alone. */
export default function MarketDepth({ market }: { market: Market }) {
  const group = useId();
  const companies = marketItems(market).filter((i) => i.sector);
  const items = companies.length > 0 ? companies : priced(market);
  const [byValue, setByValue] = useState(companies.length > 0);
  const [sector, setSector] = useState(EVERY_SECTOR);
  const { data } = useQuery({ queryKey: ["world-depth", market.slug], queryFn: () => getLongRows(items.map((i) => i.symbol)), enabled: items.length > 1, staleTime: 60 * 60_000 });
  if (!data || data.length < 2) return null;

  const sectorOf = new Map(items.map((i) => [i.symbol, i.sector]));
  const sectors = [...new Set(data.flatMap((r) => sectorOf.get(r.symbol) ?? []))].sort();
  const rows = sector === EVERY_SECTOR ? data : data.filter((r) => sectorOf.get(r.symbol) === sector);
  const hasValue = data.some((r) => r.facts?.cap_usd);
  const valuation = byValue && hasValue;
  const title = companies.length > 0 ? "Compare the companies" : "Longer returns";
  return (
    <section aria-labelledby="compare" className="mt-12 scroll-mt-28">
      <SectionHeading id="compare" title={title} subtitle={valuation ? "Size, valuation and profitability from each company's latest accounts. Tap a heading to sort." : "In its own currency unless marked ₹. Tap a heading to sort."} />
      {(hasValue || sectors.length > 1) && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {hasValue && (
            <div role="group" aria-label="Compare on" className={segmentTrack}>
              <Segment group={group} selected={byValue} onClick={() => setByValue(true)}>Valuation</Segment>
              <Segment group={group} selected={!byValue} onClick={() => setByValue(false)}>Long-run returns</Segment>
            </div>
          )}
          {sectors.length > 1 && (
            <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
              <span className="text-muted-foreground">Sector</span>
              <select value={sector} onChange={(e) => setSector(e.target.value)} className="h-11 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
                <option value={EVERY_SECTOR}>All sectors</option>
                {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="mt-4"><CompanyFacts key={valuation ? "value" : "returns"} caption={`${title}: ${market.heading}`} rows={rows} columns={valuation ? VALUATION : LONG_RUN} first={companies.length > 0 ? "Company" : "Name"} /></div>
    </section>
  );
}
