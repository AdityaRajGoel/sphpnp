import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import { signedNumber, signedPercent } from "@/lib/format-market";
import { indexPoints, loadMemberCloses, type StockPoints } from "@/lib/index-points";
import { shortDate } from "@/lib/market-data";
import type { IndexWeights } from "@/lib/market-lists";

const LISTED = 7;

function PointsList({ title, stocks, widest, names, tone }: { title: string; stocks: StockPoints[]; widest: number; names: ReadonlyMap<string, string>; tone: string }) {
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h3 className="font-semibold">{title}</h3>
      <ol className="mt-3 space-y-2.5">
        {stocks.map((s) => (
          <li key={s.symbol} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <Link to={`/stock/${encodeURIComponent(s.symbol)}`} className="min-w-0 truncate font-medium underline-offset-4 hover:text-secondary hover:underline">{names.get(s.symbol) ?? s.symbol}</Link>
              <span className="shrink-0 tabular-nums"><span className="font-semibold">{signedNumber(s.points, 1)}</span> <span className="text-muted-foreground">({signedPercent(s.pct)})</span></span>
            </div>
            {/* The bar repeats the figure beside it. */}
            <div aria-hidden className="mt-1 h-1.5 rounded-full bg-muted"><div className={`h-full rounded-full ${tone}`} style={{ width: `${(Math.abs(s.points) / widest) * 100}%` }} /></div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Which stocks moved the index in its last session. Left out on a day the members' moves do not add up to the index's own. */
export default function IndexPointsSection({ title, weights, days, names }: {
  title: string; weights: IndexWeights; days: { trade_date: string; close: number | null }[]; names: ReadonlyMap<string, string>;
}) {
  const closed = days.filter((d) => d.close !== null);
  const last = closed.at(-1), before = closed.at(-2);
  const closes = useQuery({
    queryKey: ["index-member-closes", title, last?.trade_date], queryFn: () => loadMemberCloses([...weights.bySymbol.keys()], last!.trade_date),
    enabled: last !== undefined, staleTime: 60 * 60_000, retry: 1,
  });
  if (!last || !before || !closes.data) return null;
  const move = indexPoints(closes.data, weights.bySymbol, { close: Number(last.close), prev: Number(before.close) });
  if (!move) return null;
  const up = move.stocks.slice(0, LISTED).filter((s) => s.points > 0);
  const down = [...move.stocks].reverse().slice(0, LISTED).filter((s) => s.points < 0);
  const widest = Math.max(...move.stocks.map((s) => Math.abs(s.points)));
  const change = Number(last.close) - Number(before.close);
  return (
    <section aria-labelledby="index-points" className="mt-8">
      <SectionHeading
        id="index-points" title={`What moved the ${title}`}
        subtitle={`On ${shortDate(last.trade_date)} the index moved ${signedNumber(change, 1)} points. ${move.rose} stocks added ${move.added.toFixed(1)} and ${move.fell} took away ${Math.abs(move.taken).toFixed(1)}.`}
      />
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {up.length > 0 && <PointsList title="Added most points" stocks={up} widest={widest} names={names} tone="bg-gain" />}
        {down.length > 0 && <PointsList title="Took away most points" stocks={down} widest={widest} names={names} tone="bg-destructive" />}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Worked out from NSE's closing prices and each stock's weight on {shortDate(weights.as_of)}. Weights move a little every day, so the points are close, not exact.
      </p>
    </section>
  );
}
