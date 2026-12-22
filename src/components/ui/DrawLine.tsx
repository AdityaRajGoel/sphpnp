import { useRef } from "react";
import type { CSSProperties } from "react";
import { motion, useInView } from "motion/react";
import { useScrollScrub } from "@/hooks/use-scroll-scrub";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

type Props = {
  values: number[];
  /** Tailwind height class; the box is reserved even while empty so nothing shifts. */
  className?: string;
  label: string;
  /** "light" for the navy hero surface. */
  tone?: "accent" | "light";
  /** A slow ring at the last point (transform and opacity only). */
  pulse?: boolean;
  /**
   * Tie the draw to the scroll (GSAP ScrollTrigger) instead of playing it once:
   * the line traces left to right as the chart crosses the screen and retracts
   * on the way back up. For charts below the fold; the hero keeps the timed draw.
   */
  scrub?: boolean;
};

/**
 * A closing-price line that draws itself left to right the first time it is
 * seen, with the area beneath fading in behind it and a dot landing on the
 * last point. The draw is a clip-path reveal, not a stroke dash: with
 * vector-effect="non-scaling-stroke" browsers measure dashes in screen pixels, so
 * pathLength does not span a stretched chart and half the line stayed missing
 * (22 Dec 2026). Reduced motion and the prerender get the finished chart.
 */
export default function DrawLine(props: Props) {
  // Before the hooks: they attach to the chart on mount, so it must not mount while the data loads.
  if (props.values.length < 2) return <div className={`${props.className ?? "h-24"} w-full bg-muted`} aria-hidden />;
  return props.scrub ? <ScrubbedLine {...props} /> : <TimedLine {...props} />;
}

/** Shows the chart from the left up to `hidden` (a CSS length) from the right; the overhang keeps the stroke's edges. */
const reveal = (hidden: string) => `inset(-4% ${hidden} -4% -2%)`;
const HIDDEN = reveal("100%");
const SHOWN = reveal("-2%");

/** Shared geometry: the line and area paths in a 0-100 box, and where the last point sits. */
function linePaths(values: number[]) {
  const min = Math.min(...values), max = Math.max(...values);
  const y = (v: number) => 4 + (1 - (v - min) / (max - min || 1)) * 92;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`);
  const line = `M${pts.join(" L")}`;
  return { line, area: `${line} L100,100 L0,100 Z`, lastY: y(values[values.length - 1]) };
}

/**
 * The scroll-scrubbed draw. One CSS variable, --draw (0 to 1), set by GSAP on the
 * wrapper, drives the reveal, the area's opacity and the end dot,
 * so every frame is a single style write. --draw defaults to 1: wherever the scrub
 * does not run (reduced motion, low-end device, GSAP not loaded) the chart is whole.
 */
function ScrubbedLine({ values, className = "h-24", label, tone = "accent" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const ink = tone === "light" ? "text-[hsl(222_90%_78%)]" : "text-secondary";
  const dotInk = tone === "light" ? "bg-[hsl(222_90%_78%)]" : "bg-secondary";
  useScrollScrub(
    ref,
    ({ gsap }, wrapper) => {
      gsap.fromTo(wrapper, { "--draw": 0 }, {
        "--draw": 1,
        ease: "none",
        scrollTrigger: { trigger: wrapper, start: "top 85%", end: "bottom 45%", scrub: 0.5 },
      });
    },
  );
  const { line, area, lastY } = linePaths(values);
  return (
    <div ref={ref} className={`relative w-full ${className}`} role="img" aria-label={label} style={{ "--draw": 1 } as CSSProperties}>
      <svg
        viewBox="0 0 100 100" preserveAspectRatio="none" className={`h-full w-full overflow-visible ${ink}`} aria-hidden
        style={{ clipPath: reveal("calc(100% - var(--draw) * 102%)") }}
      >
        <path d={area} fill="currentColor" fillOpacity={0.1} stroke="none" style={{ opacity: "var(--draw)" }} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span
        className={`absolute right-0 size-2 -translate-y-1/2 translate-x-1/2 rounded-full ${dotInk}`}
        style={{ top: `${lastY}%`, opacity: "clamp(0, calc((var(--draw) - 0.95) * 20), 1)" }}
      />
    </div>
  );
}

function TimedLine({ values, className = "h-24", label, tone = "accent", pulse = false }: Props) {
  const ink = tone === "light" ? "text-[hsl(222_90%_78%)]" : "text-secondary";
  const dotInk = tone === "light" ? "bg-[hsl(222_90%_78%)]" : "bg-secondary";
  const still = usePrefersReducedMotion() || isPrerender();
  // Watched on the wrapper: the chart itself starts fully clipped, which an observer reads as out of view.
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const shown = still || seen;
  const { line, area, lastY } = linePaths(values);
  const draw = (delay = 0) => ({
    initial: still ? false : ({ opacity: 0 } as const),
    // motion-exempt: part of the chart draw; no preset equivalent.
    animate: { opacity: shown ? 1 : 0 },
    transition: { duration: 0.6, delay, ease: EASE_OUT },
  });
  return (
    <div ref={ref} className={`relative w-full ${className}`} role="img" aria-label={label}>
      {/* The clip sits on a div: motion writes clipPath on an svg as an attribute, which does nothing. */}
      <motion.div
        className="h-full w-full"
        initial={still ? false : { clipPath: HIDDEN }}
        // motion-exempt: chart draw, a clip-path reveal; no preset equivalent.
        animate={{ clipPath: shown ? SHOWN : HIDDEN }}
        transition={{ duration: 1.3, ease: EASE_OUT }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`h-full w-full overflow-visible ${ink}`} aria-hidden>
          <motion.path d={area} fill="currentColor" fillOpacity={0.1} stroke="none" {...draw(0.7)} />
          <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </motion.div>
      <motion.span className={`absolute right-0 size-2 -translate-y-1/2 translate-x-1/2 rounded-full ${dotInk}`} style={{ top: `${lastY}%` }} {...draw(1.2)}>
        {pulse && <span aria-hidden className={`absolute inset-0 rounded-full border-2 ${tone === "light" ? "border-[hsl(222_90%_78%)]" : "border-secondary"} animate-ring-pulse`} />}
      </motion.span>
    </div>
  );
}
