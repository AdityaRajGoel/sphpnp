import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

/**
 * A low-to-high range with the current price marked on it. Deliberately one
 * neutral colour: near the low is not "bad" and near the high is not "good",
 * so the track carries no red-to-green ramp. The marker slides in from the low
 * end the first time the bar is seen (transform-free `left` on a 14px element;
 * still under reduced motion and in the prerender).
 */
type Props = { low: number; high: number; value: number | null; label: string; thick?: boolean };

export default function RangeBar({ low, high, value, label, thick = false }: Props) {
  const still = usePrefersReducedMotion() || isPrerender();
  const position = value !== null && high > low ? Math.min(100, Math.max(0, ((value - low) / (high - low)) * 100)) : null;
  return (
    <div
      className={`relative w-full min-w-12 rounded-pill bg-muted-foreground/25 ${thick ? "h-2.5" : "h-1.5"}`}
      role="img"
      aria-label={position === null ? label : `${label}: price at ${position.toFixed(0)}% of the range`}
    >
      {position !== null && (
        <>
          <motion.span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 origin-left rounded-pill bg-secondary/35"
            style={{ width: `${position}%` }}
            initial={still ? false : { scaleX: 0 }}
            // motion-exempt: range fill grows from the low end; scaleX only.
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: EASE_OUT }}
          />
          <motion.span
            aria-hidden="true"
            className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-pill bg-foreground ring-2 ring-card"
            initial={still ? { left: `${position}%` } : { left: "0%" }}
            // motion-exempt: the price marker travels from the low to its place on the bar.
            whileInView={{ left: `${position}%` }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: EASE_OUT }}
          />
        </>
      )}
    </div>
  );
}
