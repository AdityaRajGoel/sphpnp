import { useMemo } from "react";
import { Link } from "react-router-dom";
import { signedPercent } from "@/lib/format-market";
import type { MetricRow } from "@/lib/screener-metrics";
import { otherSectors } from "@/lib/sector-page";
import { tone } from "./format";

export default function SectorNav({ sector, universe }: { sector: string; universe: Map<string, MetricRow> }) {
  const sectors = useMemo(() => otherSectors(universe.values(), sector), [universe, sector]);
  if (sectors.length === 0) return null;
  return (
    <nav aria-label="Sectors" className="mt-10">
      <h2 className="text-h3">Other sectors</h2>
      <p className="mt-1 text-xs text-muted-foreground">With the latest day's change, weighted by market value.</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {sectors.map((s) => (
          <li key={s.name}>
            <Link to={`/sectors/${s.slug}`} className="inline-block rounded-md border px-2.5 py-1 text-sm hover:border-secondary/50">
              {s.name} <span className={`tabular-nums ${tone(s.changePct)}`}>{signedPercent(s.changePct)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
