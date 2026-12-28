import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { divergingFill } from "@/components/markets/chart-kit";
import { useStagger } from "@/components/ui/stagger";
import type { MoverRow } from "@/lib/home-movers";
import { signedPercent } from "@/lib/format-market";

const TILES = 30;
type Tile = { row: MoverRow; x: number; y: number; w: number; h: number };

/** Binary-split treemap: halve the list by weight, cut along the longer side. Returns percent boxes. */
function layout(rows: MoverRow[], x: number, y: number, w: number, h: number, aspect: number): Tile[] {
  if (rows.length === 0) return [];
  if (rows.length === 1) return [{ row: rows[0], x, y, w, h }];
  const total = rows.reduce((t, r) => t + r.market_cap, 0);
  let acc = 0;
  let cut = 1;
  while (cut < rows.length - 1 && acc + rows[cut - 1].market_cap < total / 2) { acc += rows[cut - 1].market_cap; cut++; }
  const first = rows.slice(0, cut), rest = rows.slice(cut);
  const share = first.reduce((t, r) => t + r.market_cap, 0) / total;
  // Percent units are not square: compare real proportions through the container's aspect ratio.
  if (w * aspect >= h) {
    return [...layout(first, x, y, w * share, h, aspect), ...layout(rest, x + w * share, y, w * (1 - share), h, aspect)];
  }
  return [...layout(first, x, y, w, h * share, aspect), ...layout(rest, x, y + h * share, w, h * (1 - share), aspect)];
}

/** Signed colour step: flat under 0.25%, one step to 1%, two beyond. */
const step = (c: number) => (Math.abs(c) < 0.25 ? 0 : Math.sign(c) * (Math.abs(c) < 1 ? 1 : 2));
const LEGEND = [
  { s: -2, label: "Fell 1% or more" }, { s: -1, label: "Fell a little" }, { s: 0, label: "Flat" }, { s: 1, label: "Rose a little" }, { s: 2, label: "Rose 1% or more" },
];
const ASPECT = 2.8;

/**
 * Home: the largest listed companies as boxes. Box size is market cap, colour is today's move.
 * Built from the quotes the movers table already loaded, so it adds no request.
 */
export default function MarketTreemap({ rows }: { rows: MoverRow[] }) {
  const stagger = useStagger();
  const tiles = useMemo(() => {
    const top = rows.filter((r) => r.market_cap > 0).sort((a, b) => b.market_cap - a.market_cap).slice(0, TILES);
    return layout(top, 0, 0, 100, 100, ASPECT);
  }, [rows]);
  if (tiles.length === 0) return null;
  return (
    <div data-ui className="surface rounded-surface border bg-card p-5 md:p-7">
      <h3 className="text-h3">The biggest companies today</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">Each box is a company. A bigger box means a bigger company; the colour shows how its share price moved today.</p>
      <motion.div
        role="group"
        aria-label="Heat map of the largest NSE companies by market value, coloured by today's price change"
        className="relative mt-5 aspect-[4/3] w-full overflow-hidden rounded-xl sm:aspect-[2.8/1]"
        {...stagger.parent}
      >
        {tiles.map(({ row, x, y, w, h }) => {
          const s = step(row.change_pct);
          const showName = w > 7 && h > 16;
          return (
            <motion.div key={row.symbol} className="absolute p-px" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }} {...stagger.child}>
              <Link
                to={`/stock/${encodeURIComponent(row.symbol)}`}
                title={row.symbol}
                aria-label={`${row.name}, ${row.change_pct >= 0 ? "up" : "down"} ${Math.abs(row.change_pct).toFixed(2)} percent`}
                className="flex h-full w-full flex-col justify-between overflow-hidden rounded-md p-1.5 text-foreground transition-colors hover:ring-2 hover:ring-inset hover:ring-foreground/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground"
                style={{ background: divergingFill(s) }}
              >
                {showName && <span className="truncate text-[0.6875rem] font-semibold leading-tight sm:text-xs">{row.symbol}</span>}
                {showName && <span className="font-mono text-[0.6875rem] tabular-nums sm:text-xs">{signedPercent(row.change_pct)}</span>}
              </Link>
            </motion.div>
          );
        })}
      </motion.div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground" aria-label="Colour key">
        {LEGEND.map((l) => (
          <li key={l.s} className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded" style={{ background: divergingFill(l.s) }} />{l.label}</li>
        ))}
      </ul>
    </div>
  );
}
