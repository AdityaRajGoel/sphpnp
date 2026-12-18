import { useRef } from "react";
import type { CSSProperties } from "react";
import { motion } from "motion/react";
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
 * last point. Plain SVG (pathLength), transform/opacity only. Reduced motion
 * and the prerender get the finished chart.
 */
export default function DrawLine(props: Props) {
  return props.scrub ? <ScrubbedLine {...props} /> : <TimedLine {...props} />;
}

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
 * wrapper, drives the stroke's dash offset, the area's opacity and the end dot,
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
    values.length >= 2,
  );
  if (values.length < 2) return <div className={`${className} w-full bg-muted`} aria-hidden />;
  const { line, area, lastY } = linePaths(values);
  return (
    <div ref={ref} className={`relative w-full ${className}`} role="img" aria-label={label} style={{ "--draw": 1 } as CSSProperties}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`h-full w-full overflow-visible ${ink}`} aria-hidden>
        <path d={area} fill="currentColor" fillOpacity={0.1} stroke="none" style={{ opacity: "var(--draw)" }} />
        <path
          d={line} pathLength={1} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          style={{ strokeDasharray: 1, strokeDashoffset: "calc(1 - var(--draw))" }}
        />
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
  if (values.length < 2) return <div className={`${className} w-full bg-muted`} aria-hidden />;
  const { line, area, lastY } = linePaths(values);
  const draw = (delay = 0) => ({
    initial: still ? false : ({ opacity: 0 } as const),
    // motion-exempt: SVG pathLength line draw; no preset equivalent.
    whileInView: { opacity: 1 },
    viewport: { once: true, amount: 0.3 },
    transition: { duration: 0.6, delay, ease: EASE_OUT },
  });
  return (
    <div className={`relative w-full ${className}`} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={`h-full w-full overflow-visible ${ink}`} aria-hidden>
        <motion.path d={area} fill="currentColor" fillOpacity={0.1} stroke="none" {...draw(0.7)} />
        <motion.path
          d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
          initial={still ? false : { pathLength: 0 }}
          // motion-exempt: SVG pathLength line draw; no preset equivalent.
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 1.3, ease: EASE_OUT }}
        />
      </svg>
      <motion.span className={`absolute right-0 size-2 -translate-y-1/2 translate-x-1/2 rounded-full ${dotInk}`} style={{ top: `${lastY}%` }} {...draw(1.2)}>
        {pulse && <span aria-hidden className={`absolute inset-0 rounded-full border-2 ${tone === "light" ? "border-[hsl(222_90%_78%)]" : "border-secondary"} animate-ring-pulse`} />}
      </motion.span>
    </div>
  );
}
