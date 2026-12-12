import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { motion, useInView } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { EASE_OUT } from "@/lib/motion";
import SectionHeader from "@/components/ui/section-header";
import AnimatedNumber from "@/components/ui/animated-number";
import { useStagger } from "@/components/ui/stagger";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { isPrerender } from "@/lib/prerender";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { computeBreadth, type Share } from "@/lib/market-breadth";
import { getWorldBoard } from "@/lib/world-markets";
import { istDateTime } from "@/lib/market-movers";
import { HeatStrip } from "@/components/markets/WorldMarketsSection";

/**
 * Home: how broad the market's trend is, from each tracked stock's own bars,
 * and how the world's main indices last closed. Each tile opens the screener
 * scan that lists its stocks. Loads once the section nears the screen, and
 * never in the prerender.
 */
export default function MarketGlance() {
  const ref = useRef<HTMLElement>(null);
  const near = useInView(ref, { once: true, margin: "600px 0px" });
  const enabled = near && !isPrerender();
  const universe = useScreenerUniverse({ enabled });
  const board = useQuery({ queryKey: ["world-board"], queryFn: getWorldBoard, staleTime: 15 * 60_000, retry: 1, enabled });
  const stagger = useStagger();
  const still = usePrefersReducedMotion() || isPrerender();
  const breadth = useMemo(() => (universe.data ? computeBreadth(universe.data.values()) : null), [universe.data]);

  // Today's advances sit in the movers section just above; these are the slower measures.
  const tiles: { label: string; share: Share | undefined; href: string }[] = [
    { label: "Above their 200-day average", share: breadth?.above200, href: "/screener?scan=above_200" },
    { label: "50-day average above 200-day", share: breadth?.golden, href: "/screener?scan=golden" },
    { label: "In a strong uptrend (ADX over 25)", share: breadth?.trendingUp, href: "/screener?scan=strong_uptrend" },
    { label: "RSI (14) at 30 or below", share: breadth?.rsiOversold, href: "/screener?scan=rsi_oversold" },
  ];

  return (
    <section ref={ref} aria-labelledby="glance-h" className="container mx-auto px-4 pb-20 md:pb-28">
      <SectionHeader
        id="glance-h"
        eyebrow="Market health"
        title="How broad the trend is"
        description="Is the whole market rising, or only a few big names? Each tile shows the share of stocks passing one test."
        action={<Link to="/market-pulse" className="inline-flex min-h-11 items-center font-sans text-base font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">Open Market Pulse</Link>}
      />

      <motion.div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4" {...stagger.parent}>
        {tiles.map((t) => (
          <motion.div key={t.href} {...stagger.child} className="flex">
          <Link to={t.href} data-ui className="group flex min-h-[9.5rem] flex-1 flex-col surface rounded-surface border bg-card p-5 surface-interactive">
            <span className="font-sans text-[0.9375rem] text-muted-foreground">{t.label}</span>
            {universe.isError ? (
              <span className="mt-auto pt-3 font-sans text-sm text-muted-foreground">Not available right now</span>
            ) : t.share ? (
              <>
                <span className="mt-auto pt-3 font-mono text-[2.25rem] font-medium leading-none tracking-[-0.03em] tabular-nums text-foreground group-hover:text-secondary">
                  <AnimatedNumber value={t.share.pct} format={(v) => `${Math.round(v)}%`} fallback="–" />
                </span>
                <span className="mt-3 block h-2 overflow-hidden rounded-pill bg-muted" aria-hidden>
                  <motion.span
                    className="block h-full origin-left rounded-pill bg-secondary"
                    style={{ width: `${t.share.pct ?? 0}%` }}
                    initial={still ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.8, delay: 0.1, ease: EASE_OUT }}
                  />
                </span>
                <span className="mt-2 font-sans text-sm tabular-nums text-muted-foreground">
                  {t.share.count.toLocaleString("en-IN")} of {t.share.known.toLocaleString("en-IN")} stocks
                </span>
              </>
            ) : (
              <span className="mt-auto block h-14 skeleton rounded" aria-hidden />
            )}
          </Link>
          </motion.div>
        ))}
      </motion.div>

      {board.data && board.data.groups.world.length > 0 && (
        <div data-ui className="mt-5 surface rounded-surface border bg-card p-5 md:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-heading text-[1.375rem] leading-tight">World markets, last close</h3>
            <span className="font-sans text-sm text-muted-foreground">Updated {istDateTime(board.data.generated_at)} IST</span>
          </div>
          <HeatStrip rows={board.data.groups.world} />
          <Link to="/global-markets" className="mt-4 inline-flex min-h-11 items-center font-sans text-base font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">
            Global markets, and investing in US stocks
          </Link>
        </div>
      )}
      <p className="mt-4 font-sans text-sm text-muted-foreground">
        Shares of the stocks where each figure is known, computed daily from each stock&apos;s own price history. Information only, not investment advice.
      </p>
    </section>
  );
}
