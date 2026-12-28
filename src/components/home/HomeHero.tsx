import { signedPercent } from "@/lib/format-market";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { motion } from "motion/react";
import { indexCloses, latestIndexValuations, shortDate } from "@/lib/market-data";
import { indexPath } from "@/lib/market-lists";
import { recentIndexCloses } from "@/lib/index-sparks";
import { useStagger } from "@/components/ui/stagger";
import AnimatedNumber from "@/components/ui/animated-number";
import DrawLine from "@/components/ui/DrawLine";
import Sparkline from "@/components/ui/sparkline";
import StatTile from "@/components/ui/stat-tile";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { canRunAmbientMotion } from "@/lib/device-capabilities";
import { isPrerender } from "@/lib/prerender";

const HeroNetwork = lazy(() => import("@/components/home/HeroNetwork"));
/** Wait this long after load before fetching the ambient effect, so it never competes with first paint. */
const AMBIENT_IDLE_TIMEOUT_MS = 2500;

/** True once the page is idle on a device that can afford the hero's ambient network. */
function useAmbientMotion(): boolean {
  const reduced = usePrefersReducedMotion();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (reduced || isPrerender() || !canRunAmbientMotion()) return;
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setOn(true), { timeout: AMBIENT_IDLE_TIMEOUT_MS });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(() => setOn(true), AMBIENT_IDLE_TIMEOUT_MS); // Safari has no idle callback
    return () => globalThis.clearTimeout(id);
  }, [reduced]);
  return on && !reduced;
}

export const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? "–" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Cards that overlap the hero's lower edge: name as the site knows it (DB casing) and its page. */
const CARD_INDICES = ["Nifty Bank", "Nifty Midcap 100", "Nifty IT", "Nifty Smallcap 100"];
export const SPARK_NAMES = ["Nifty 50", "Nifty Bank", "Nifty Next 50", "Nifty Midcap 100", "Nifty Smallcap 100", "Nifty IT", "Nifty FMCG", "Nifty Pharma", "Nifty Auto"];

export const useIndexSparks = () => useQuery({ queryKey: ["home-index-sparks"], queryFn: () => recentIndexCloses(SPARK_NAMES), staleTime: 15 * 60_000 });

export function ChangeChip({ value }: { value: number | null }) {
  if (value === null) return null;
  const tone = value >= 0 ? "bg-gain/10 text-gain" : "bg-destructive/10 text-destructive";
  return <span className={`rounded-pill px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${tone}`}>{signedPercent(value)}</span>;
}

/**
 * Home masthead: a navy surface with the headline on the left and the Nifty 50's year on the
 * right, drawn large; four more indices overlap its lower edge. Text is in the first paint
 * (no entrance fade on the LCP element); only the line and the figures animate.
 */
export default function HomeHero() {
  const vals = useQuery({ queryKey: ["home-market-sheet"], queryFn: latestIndexValuations, staleTime: 5 * 60_000 });
  const closes = useQuery({ queryKey: ["home-nifty-closes"], queryFn: () => indexCloses("Nifty 50"), staleTime: 30 * 60_000 });
  const sparks = useIndexSparks();
  const stagger = useStagger();
  const ambient = useAmbientMotion();
  const find = (name: string) => vals.data?.find((r) => r.index_name.toUpperCase() === name.toUpperCase());
  const nifty = find("Nifty 50");
  const series = (closes.data ?? []).slice(-250).map((r) => r.close).filter((c): c is number => c !== null);
  const hi = series.length ? Math.max(...series) : null;
  const lo = series.length ? Math.min(...series) : null;

  return (
    <section aria-labelledby="home-h" className="container mx-auto px-4 pt-4 md:pt-6">
      <div className="bg-hero surface-hero on-dark relative overflow-hidden">
        {ambient && <Suspense fallback={null}><HeroNetwork /></Suspense>}
        <div className="relative grid lg:grid-cols-12">
          <div className="flex flex-col justify-center px-6 pb-8 pt-10 md:px-12 md:pb-12 md:pt-12 lg:col-span-6">
            <p className="mb-5 inline-flex items-center gap-2 text-[0.8125rem] text-white/80">
              <span aria-hidden className="size-2 rounded-full bg-[hsl(150_60%_55%)]" />
              {nifty ? `Latest NSE close, ${shortDate(nifty.trade_date)}` : "Latest NSE close"}
            </p>
            <h1 id="home-h" className="text-display text-white">The market, read plainly</h1>
            <p className="mt-5 max-w-[46ch] text-base text-white/80 md:text-lg">
              Free research on 2,000+ NSE stocks, IPOs, F&amp;O and foreign-investor flows. Every figure shown with what it means. No tips, no ratings.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to="/open-account" className="pressable inline-flex min-h-12 items-center gap-2 rounded-lg bg-white px-5 text-[0.9375rem] font-semibold text-[#14213D] shadow-elev-2 hover:bg-white/90">
                Open an account <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link to="/screener" className="pressable inline-flex min-h-12 items-center gap-2 rounded-lg bg-white/10 px-5 text-[0.9375rem] font-semibold text-white ring-1 ring-inset ring-white/20 hover:bg-white/15">
                <SlidersHorizontal className="size-4" aria-hidden /> Screen stocks
              </Link>
            </div>
          </div>

          <div className="relative flex flex-col justify-end lg:col-span-6">
            <div className="mx-6 mb-4 self-start rounded-xl bg-[hsl(222_45%_22%)] px-5 py-4 dark:bg-white/[0.06] ring-1 ring-inset ring-white/10 sm:mx-12 lg:absolute lg:left-0 lg:top-10 lg:mx-0 lg:mb-0">
              <p className="flex items-center justify-between gap-6 text-[0.8125rem] text-white/80"><span>Nifty 50, the main index</span><span className="font-mono text-xs">1 year</span></p>
              <p className="mt-1 font-mono text-[2.25rem] font-medium leading-none tracking-[-0.04em] tabular-nums text-white">
                <AnimatedNumber value={nifty?.close ?? null} format={(v) => fmt(v)} fallback="–" />
              </p>
              {nifty?.change_pct != null && (
                <p className={`mt-1.5 font-mono text-sm tabular-nums ${nifty.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>
                  {signedPercent(nifty.change_pct)} on the day
                </p>
              )}
              {hi !== null && lo !== null && <p className="mt-2 font-mono text-[0.6875rem] text-white/75">1-year low {fmt(lo, 0)} · high {fmt(hi, 0)}</p>}
            </div>
            <div className="relative lg:pt-28 [mask-image:linear-gradient(to_right,transparent,#000_14%)]">
              <DrawLine
                values={series}
                tone="light"
                pulse
                className="h-44 lg:h-52"
                label={`Nifty 50 closing level over the past year, from ${fmt(lo, 0)} to ${fmt(hi, 0)}, ending at ${fmt(nifty?.close)}`}
              />
            </div>
          </div>
        </div>
      </div>

      <motion.ul className="relative z-10 -mt-8 grid grid-cols-2 gap-3 px-2 sm:px-4 lg:grid-cols-4 lg:gap-5 lg:px-6" {...stagger.parent}>
        {CARD_INDICES.map((name) => {
          const r = find(name);
          return (
            <motion.li key={name} {...stagger.child}>
              <Link to={indexPath(name)} className="block rounded-surface focus-visible:outline-offset-4">
                <StatTile
                  explain={false}
                  className="h-full transition-shadow duration-fast hover:shadow-elev-2"
                  label={name}
                  badge={<ChangeChip value={r?.change_pct ?? null} />}
                  value={<AnimatedNumber value={r?.close ?? null} format={(v) => fmt(v)} fallback="–" />}
                  trailing={<Sparkline values={sparks.data?.[name.toUpperCase()] ?? []} width={72} height={30} className="hidden sm:inline-block" />}
                />
              </Link>
            </motion.li>
          );
        })}
      </motion.ul>
    </section>
  );
}
