import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

/**
 * Signed bars around a zero line, oldest first. Bars grow from the zero line
 * (scaleY, transform only) when scrolled into view. Gain/loss colours mark a
 * real positive/negative figure only; reduced motion and the prerender get
 * finished bars.
 */
export default function MiniBars({ values, label, className = "h-14" }: { values: number[]; label: string; className?: string }) {
  const still = usePrefersReducedMotion() || isPrerender();
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) return null;
  const max = Math.max(...clean.map(Math.abs)) || 1;
  return (
    <div className={`relative flex w-full items-stretch gap-[3px] ${className}`} role="img" aria-label={label}>
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-border" />
      {clean.map((v, i) => {
        const h = Math.max((Math.abs(v) / max) * 50, 2);
        return (
          <div key={i} className="relative flex-1">
            <motion.span
              aria-hidden
              className={`absolute inset-x-0 rounded-[2px] ${v >= 0 ? "bg-gain" : "bg-destructive"}`}
              style={{ height: `${h}%`, ...(v >= 0 ? { bottom: "50%", transformOrigin: "bottom" } : { top: "50%", transformOrigin: "top" }) }}
              initial={still ? false : { scaleY: 0 }}
              // motion-exempt: bar grows from the zero line (scaleY); no preset equivalent.
              whileInView={{ scaleY: 1 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.4, delay: i * 0.03, ease: EASE_OUT }}
            />
          </div>
        );
      })}
    </div>
  );
}
