import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Sigma } from "lucide-react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import { revealSection } from "@/lib/motion";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { displayMetric, METRIC_BY_ID } from "@/lib/screener-metrics";
import { matchingScans, SCAN_GROUPS } from "@/lib/screener-scans";
import { AutoTerm } from "@/components/ui/term";

// Raw figures only: no factor percentiles, composite, rank or fair-value estimate.
const DERIVED = ["earnings_yield", "roe_to_pb", "momentum_12_1", "return_to_vol", "fcf_yield", "peg"];
// Scans built on our own percentile scores or ranks stay in the screener, not on a stock's page.
const SCORE_SCANS = new Set(["top_composite", "quality_momentum", "value_quality", "magic_formula"]);

/**
 * Metrics derived from this stock's own figures, and every screener condition
 * it currently meets, each linking back to the screener with that scan applied.
 * Renders nothing for a stock outside the screener universe.
 */
export default function StockResearchProfile({ symbol }: { symbol: string }) {
  const { data } = useScreenerUniverse();
  const row = data?.get(symbol.toUpperCase());
  const scans = useMemo(() => matchingScans(row).filter((s) => !SCORE_SCANS.has(s.id)), [row]);
  if (!row) return null;

  const derived = DERIVED.map((id) => METRIC_BY_ID.get(id)!).filter((m) => m.get(row) !== null);
  if (derived.length === 0 && scans.length === 0) return null;

  return (
    <motion.section {...revealSection} aria-labelledby="research-profile">
      <Card className="p-4 sm:p-5">
        <h2 id="research-profile" className="flex items-center gap-2 text-h3">
          <Sigma className="h-4 w-4 text-secondary shrink-0" aria-hidden="true" /> Derived metrics
        </h2>

        {derived.length > 0 && (
          <TileGrid as="dl" plain phone={1} tablet={2} desktop={3} className="mt-3 !gap-y-0">
            {derived.map((m) => (
              <div key={m.id} className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2">
                <dt className="text-sm text-muted-foreground" title={m.title}><AutoTerm>{m.label}</AutoTerm></dt>
                <dd className="text-sm font-semibold tabular-nums">{displayMetric(m, row)}</dd>
              </div>
            ))}
          </TileGrid>
        )}

        {scans.length > 0 && (
          <div className="mt-5">
            <h3 className="font-sans text-xs font-semibold text-muted-foreground">Screener conditions it meets today</h3>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {scans.map((s) => (
                <li key={s.id}>
                  <Link
                    to={`/screener?scan=${s.id}`}
                    title={`${SCAN_GROUPS.find((g) => g.id === s.group)?.label}: ${s.desc}`}
                    className="inline-block rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:text-secondary transition-colors bg-card"
                  >
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-4 text-xs text-muted-foreground">
          Each condition describes where a figure sits today. Hover a label for its definition.
        </p>
      </Card>
    </motion.section>
  );
}
