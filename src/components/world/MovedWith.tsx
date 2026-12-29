import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/markets/chart-kit";
import LinkList, { type LinkRow } from "@/components/world/moves/LinkList";
import { instrumentOf } from "@/lib/market-pages";
import { GRID, getSeries, isRupeeRate } from "@/lib/moves-together-data";
import { MOVES_PATH, rankAgainst, type Years } from "@/lib/moves-together";
import { NIFTY } from "@/lib/world-instruments";

const YEARS: Years = 5;
const EACH = 3;
const HOUR = 60 * 60_000;

/** Only what has a price in rupees: not a yield, a gauge or a pair of two foreign currencies. */
const comparable = (symbol: string): boolean => {
  const kind = instrumentOf(symbol)?.item.kind ?? "price";
  return symbol === NIFTY || (!!instrumentOf(symbol) && (kind === "price" || kind === "index")) || isRupeeRate(symbol);
};

async function load(symbol: string): Promise<{ most: LinkRow[]; least: LinkRow[] } | null> {
  const data = await getSeries([...new Set([...GRID.map((g) => g.symbol), symbol])]);
  const own = data.get(symbol)!.series;
  if (own.size === 0) return null;
  const others = new Map(GRID.map((g) => [g.symbol, data.get(g.symbol)!.series]));
  const ranked = rankAgainst(symbol, own, others, YEARS).map((r) => ({ ...r, name: GRID.find((g) => g.symbol === r.symbol)!.name }));
  return ranked.length < EACH * 2 ? null : { most: ranked.slice(0, EACH), least: ranked.slice(-EACH).reverse() };
}

/** What one instrument moved with most and least closely, for its own page. Nothing when there is too little history. */
export default function MovedWith({ symbol }: { symbol: string }) {
  const query = useQuery({ queryKey: ["moved-with", symbol], queryFn: () => load(symbol), staleTime: HOUR, retry: 1, enabled: comparable(symbol) });
  if (!comparable(symbol) || (!query.isLoading && !query.data)) return null;
  return (
    <section aria-labelledby="moved-with" className="mt-12 scroll-mt-28">
      <SectionHeading id="moved-with" title="What it moved with" subtitle={`Monthly moves in rupees over up to ${YEARS} years. Past links can break.`} />
      {query.data ? (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {([["Moved with it most closely", query.data.most], ["Moved with it least", query.data.least]] as const).map(([title, rows]) => (
            <div key={title} className="min-w-0">
              <h3 className="mb-2 text-sm font-semibold">{title}</h3>
              <LinkList of={symbol} rows={rows} years={YEARS} />
            </div>
          ))}
        </div>
      ) : <Skeleton className="mt-4 h-[26rem] w-full md:h-56" />}
      <p className="mt-2 text-xs text-muted-foreground">
        <span>From Yahoo Finance prices.</span>{" "}
        <Link to={MOVES_PATH} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary">See how markets move together</Link>
      </p>
    </section>
  );
}
