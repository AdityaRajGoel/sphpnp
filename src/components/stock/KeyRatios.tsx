import { useMemo } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { revealSection } from "@/lib/motion";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { sectorPeers } from "@/lib/stock-peers";
import { buildKeyRatios, type RatioArea } from "@/lib/key-ratios";
import { AutoTerm } from "@/components/ui/term";

const AREAS: RatioArea[] = ["Profitability", "Growth", "Balance sheet", "Valuation", "Price action"];

/** The latest ratios, grouped, each with what it measures. No ticks, thresholds or tally. */
export default function KeyRatios({ symbol }: { symbol: string }) {
  const { data } = useScreenerUniverse();
  const items = useMemo(
    () => buildKeyRatios(data?.get(symbol.toUpperCase()), sectorPeers(data, symbol)?.median.pe ?? null),
    [data, symbol],
  );
  if (items.length < 3) return null;

  return (
    <motion.section {...revealSection} aria-labelledby="key-ratios-heading">
      <Card className="p-4 sm:p-5">
        <h2 id="key-ratios-heading" className="text-h3">Key ratios</h2>
        <div className="mt-4 gap-x-10 md:columns-2">
          {AREAS.map((area) => {
            const inArea = items.filter((i) => i.area === area);
            if (inArea.length === 0) return null;
            return (
              <div key={area} className="mb-5 break-inside-avoid last:mb-0">
                <h3 className="font-sans text-xs font-semibold text-muted-foreground">{area}</h3>
                <dl className="mt-1 divide-y divide-border/60">
                  {inArea.map((item) => (
                    <div key={item.id} className="py-2">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <dt className="font-medium"><AutoTerm>{item.label}</AutoTerm></dt>
                        <dd className="shrink-0 font-semibold tabular-nums">{item.value}</dd>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.definition}</p>
                    </div>
                  ))}
                </dl>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Latest reported figures. Ratios differ by industry; compare a company with its own history and its sector.</p>
      </Card>
    </motion.section>
  );
}
