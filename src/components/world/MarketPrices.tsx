import { useMemo, useState } from "react";
import LiveIndicator from "@/components/ui/live-indicator";
import { SectionHeading } from "@/components/markets/chart-kit";
import CurrencySelect from "@/components/world/CurrencySelect";
import MarketTable from "@/components/world/MarketTable";
import { useLiveRates } from "@/hooks/use-live-rates";
import { symbolsDidNotAnswer } from "@/lib/format-market";
import { LOCAL, isPrice, type Market, type MarketBoard } from "@/lib/market-pages";

/** The day most rows are from, so only a row from another day needs its date shown. */
function usualDate(board: MarketBoard): string | null {
  const counts = new Map<string, number>();
  for (const r of board.rows) counts.set(r.as_of, (counts.get(r.as_of) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] ?? null;
}

/** A market's prices, group by group, in its own currency or one the reader picks. Refreshed every five minutes. */
export default function MarketPrices({ market, board, groups = market.groups }: { market: Market; board: MarketBoard; groups?: Market["groups"] }) {
  const [shown, setShown] = useState(LOCAL);
  const rates = useLiveRates().data?.rates;
  const asOf = usualDate(board);
  const tables = useMemo(() => {
    const bySymbol = new Map(board.rows.map((r) => [r.symbol, r]));
    return groups.map((g) => ({ ...g, rows: g.items.flatMap((i) => bySymbol.get(i.symbol) ?? []) })).filter((g) => g.rows.length > 0);
  }, [board, groups]);
  const rows = tables.flatMap((t) => t.rows);
  const note = shown === LOCAL
    ? "Prices and changes in each market's own currency."
    : shown === "INR" && rows.some((r) => r.inr)
      ? "Prices in rupees at the latest rate. Changes include the currency's own move against the rupee."
      : `Prices in ${shown} at the latest rate. Changes are still in the original currency.`;
  if (tables.length === 0) return null;

  return (
    <>
      {rows.some(isPrice) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" role="status">{note}</p>
          <CurrencySelect id="show-prices-in" label="Show prices in" value={shown} onChange={setShown} withLocal className="w-full sm:w-auto" />
        </div>
      )}
      {tables.map((group) => (
        <section key={group.id} aria-labelledby={`group-${group.id}`} className="mt-8 scroll-mt-28 first:mt-0">
          <SectionHeading id={`group-${group.id}`} title={group.title} subtitle={group.note} />
          <div className="mt-4"><MarketTable caption={`${group.title}: ${market.heading}`} rows={group.rows} shown={shown} rates={rates} asOf={asOf} /></div>
        </section>
      ))}
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <LiveIndicator updatedAt={board.generated_at} />
        <span>Tap a period to sort by it.{board.failed.length > 0 && ` ${symbolsDidNotAnswer(board.failed.length)}`}</span>
      </p>
    </>
  );
}
