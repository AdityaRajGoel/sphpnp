import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { revealSection } from "@/lib/motion";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { displayMetric, formatMetric, METRIC_BY_ID } from "@/lib/screener-metrics";
import { listSlug } from "@/lib/market-lists";
import { PEER_METRICS, sectorPeers } from "@/lib/stock-peers";
import { AutoTerm } from "@/components/ui/term";

/**
 * screener.in's peer comparison: the sector's largest tracked companies with
 * the stock beside them, and the sector median underneath. No cell is tinted
 * as better or worse: lower P/E or higher growth is a comparison, not a merit.
 */
export default function PeerComparison({ symbol }: { symbol: string }) {
  const { data } = useScreenerUniverse();
  const peers = useMemo(() => sectorPeers(data, symbol), [data, symbol]);
  if (!peers) return null;

  // A column that is a dash for every company and for the median says nothing: leave it out.
  const columns = PEER_METRICS.map((id) => METRIC_BY_ID.get(id)!).filter(
    (m) => peers.median[m.id] !== null || peers.rows.some((r) => displayMetric(m, r) !== "—"),
  );
  const self = symbol.toUpperCase();

  return (
    <motion.section {...revealSection} aria-labelledby="peers-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="peers-heading" className="flex items-center gap-2 text-h3">
          <Users className="h-5 w-5 text-secondary shrink-0" aria-hidden="true" /> Peer comparison
        </h2>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Link to={`/sectors/${listSlug(peers.sector)}`} className="link-arrow inline-flex min-h-11 items-center text-sm font-medium text-secondary md:min-h-0">
            {`${peers.sector} sector page`}
          </Link>
          <Link to={`/screener?sector=${encodeURIComponent(peers.sector)}`} className="link-arrow inline-flex min-h-11 items-center text-sm font-medium text-secondary md:min-h-0">
            All {peers.size} in {peers.sector}
          </Link>
        </div>
      </div>
      <Card className="overflow-hidden p-0">
        <div className="relative overflow-x-auto">
          <table className="data-table w-full min-w-[720px] text-sm">
            <caption className="sr-only">Largest {peers.sector} companies tracked, with sector medians</caption>
            <thead>
              <tr className="border-b bg-muted/40">
                <th scope="col" className="sticky left-0 bg-muted p-3 text-left font-medium">Company</th>
                {columns.map((m) => (
                  <th key={m.id} scope="col" title={m.title} className="whitespace-nowrap p-3 text-right font-medium"><AutoTerm>{m.label}</AutoTerm></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {peers.rows.map((r) => {
                const isSelf = r.symbol === self;
                return (
                  <tr key={r.symbol} aria-current={isSelf ? "true" : undefined} className={`border-b transition-colors last:border-0 ${isSelf ? "bg-secondary/[0.07]" : "hover:bg-muted/30"}`}>
                    <th scope="row" className={`sticky left-0 p-3 text-left font-normal ${isSelf ? "bg-card font-semibold" : "bg-card"}`}>
                      {isSelf ? (
                        <span>{r.quote?.name ?? r.symbol}</span>
                      ) : (
                        <Link to={`/stock/${r.symbol}`} className="hover:text-secondary hover:underline underline-offset-4">{r.quote?.name ?? r.symbol}</Link>
                      )}
                      <span className="ml-2 tabular-nums text-xs text-muted-foreground">{r.symbol}</span>
                    </th>
                    {columns.map((m) => {
                      return (
                        <td key={m.id} className="whitespace-nowrap p-3 text-right tabular-nums">
                          {displayMetric(m, r)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 bg-muted/30 text-muted-foreground">
                <th scope="row" className="sticky left-0 bg-muted p-3 text-left font-medium">Sector median</th>
                {columns.map((m) => (
                  <td key={m.id} className="p-3 text-right tabular-nums">{formatMetric(peers.median[m.id], m.unit)}</td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        Sector as classified in the tracked universe; medians use every tracked {peers.sector} company, and P/E only profitable ones.
      </p>
    </motion.section>
  );
}
