import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatRupees, type GmpSnapshot } from "@/lib/ipo";
import { impliedListingPrice } from "@/lib/ipo-sections";

const LONG = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
/** Phones: no year, so the date, GMP and implied price columns all fit without scrolling. */
const SHORT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * The chart plots `gmp` over time, but each observation also carries an
 * estimated listing price and the source(s) behind it — data the chart line
 * alone doesn't show. This is the raw record: one row per recorded
 * observation, newest first, so every figure `gmp_history` holds for this
 * IPO is visible somewhere, not just the latest snapshot's summary card.
 */
export default function IPOGmpHistoryTable({ history, priceBandMax = null }: { history: GmpSnapshot[]; priceBandMax?: number | null }) {
  if (history.length === 0) return null;
  // The source's own estimate, else the upper band plus that day's GMP; the column is dropped when no row has either.
  const rows = [...history].reverse().map((point) => ({ ...point, implied: impliedListingPrice({ est_listing_price: point.est_listing_price, gmp: point.gmp, price_band_max: priceBandMax }) }));
  const showImplied = rows.some((row) => row.implied !== null);

  return (
    <div className="mt-4 max-h-64 max-w-full overflow-y-auto overflow-x-auto rounded-lg bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="max-sm:px-2">Observed</TableHead>
            <TableHead className="text-right max-sm:px-2">GMP</TableHead>
            {showImplied && <TableHead className="text-right max-sm:px-2"><span className="sm:hidden">Implied listing</span><span className="hidden sm:inline">GMP-implied listing price</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((point) => (
            <TableRow key={point.captured_at}>
              <TableCell className="whitespace-nowrap text-muted-foreground max-sm:px-2">
                <span className="sm:hidden">{SHORT.format(new Date(point.captured_at))}</span>
                <span className="hidden sm:inline">{LONG.format(new Date(point.captured_at))}</span>
              </TableCell>
              <TableCell className="text-right font-semibold tabular-nums max-sm:px-2">{formatRupees(point.gmp)}</TableCell>
              {showImplied && <TableCell className="text-right tabular-nums max-sm:px-2">{formatRupees(point.implied)}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
