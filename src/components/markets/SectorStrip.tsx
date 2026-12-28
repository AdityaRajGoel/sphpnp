import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import SectionHeader from "@/components/ui/section-header";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { useScreenerStocks } from "@/hooks/useScreenerStocks";
import { newestSession } from "@/lib/price-session";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";
import { sectorTiles, type SectorTile } from "@/lib/sector-heatmap";
import { signedPercent } from "@/lib/format-market";

const pct = (v: number) => signedPercent(v);

/** Every sector's day change as a bar from a centre line, best first. Bars grow from the centre once in view (scaleX). */
export function SectorStrip({ tiles }: { tiles: SectorTile[] }) {
  const still = usePrefersReducedMotion() || isPrerender();
  const sorted = useMemo(() => [...tiles].sort((a, b) => b.changePct - a.changePct), [tiles]);
  const max = Math.max(...sorted.map((t) => Math.abs(t.changePct)), 0.01);
  return (
    <ul className="grid gap-x-8 gap-y-1.5 sm:grid-cols-2" aria-label="Sector change today, best first">
      {sorted.map((t, i) => (
        <li key={t.name} className="grid grid-cols-[minmax(0,8.5rem)_1fr_3.75rem] items-center gap-3 text-sm">
          <Link to={`/sectors/${t.slug}`} className="truncate text-muted-foreground hover:text-foreground">{t.name}</Link>
          <span className="relative h-2.5">
            <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-border" />
            <motion.span
              aria-hidden
              className={`absolute inset-y-0 rounded-full ${t.changePct >= 0 ? "bg-gain" : "bg-destructive"}`}
              style={{ width: `${(Math.abs(t.changePct) / max) * 50}%`, ...(t.changePct >= 0 ? { left: "50%", transformOrigin: "left" } : { right: "50%", transformOrigin: "right" }) }}
              initial={still ? false : { scaleX: 0 }}
              // motion-exempt: bar grows from its baseline (scaleX); no preset equivalent.
              whileInView={{ scaleX: 1 }}
              viewport={{ once: true, amount: 0.8 }}
              transition={{ duration: 0.45, delay: Math.min(i, 12) * 0.03, ease: EASE_OUT }}
            />
          </span>
          <span className="text-right font-mono text-xs tabular-nums">{pct(t.changePct)}</span>
        </li>
      ))}
    </ul>
  );
}


/** A self-contained "Sectors today" card for pages outside Market Pulse. */
export function SectorPerformance() {
  const { stocks, loading } = useScreenerStocks();
  const { rows, when } = useMemo(() => newestSession(stocks), [stocks]);
  const tiles = useMemo(() => sectorTiles(rows), [rows]);
  if (!loading && tiles.length === 0) return null;
  return (
    <section aria-labelledby="sector-perf" className="mt-10">
      <SectionHeader compact as="h2" id="sector-perf" eyebrow="Sectors" title={`Sectors ${when}`} description="Each bar is a sector's change over the session, weighted by market value. Best first." className="mb-4" />
      <Card className="p-4 sm:p-5">{loading ? <Skeleton className="h-40 w-full" /> : <SectorStrip tiles={tiles} />}</Card>
    </section>
  );
}
