import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

/**
 * Small flat diagrams for the home cards: solid token fills, one 2px stroke.
 * Each draws itself once when first seen; reduced motion and the prerender get
 * the finished picture.
 */
function useStill() {
  return usePrefersReducedMotion() || isPrerender();
}

const ART = "h-20 w-auto max-w-full text-foreground";

/** Rows of bars with a limit line: "set the limits you care about". */
export function ScreenerArt() {
  const still = useStill();
  const bars = [78, 52, 90, 34, 66, 24];
  return (
    <svg viewBox="0 0 180 80" className={ART} aria-hidden>
      {bars.map((w, i) => (
        <g key={i}>
          <rect x="0" y={i * 13} width="180" height="9" className="fill-muted" />
          <motion.rect
            x="0" y={i * 13} width={w * 1.8} height="9"
            className={w >= 50 ? "fill-secondary" : "fill-border"}
            style={{ transformOrigin: "0 50%" }}
            initial={still ? false : { scaleX: 0 }}
            // motion-exempt: flat diagram drawn on first view; scaleX/opacity only.
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: i * 0.05, ease: EASE_OUT }}
          />
        </g>
      ))}
      <motion.line
        x1="90" x2="90" y1="-2" y2="80" stroke="currentColor" strokeWidth="2" strokeDasharray="3 3"
        initial={still ? false : { opacity: 0 }}
        // motion-exempt: flat diagram drawn on first view; scaleX/opacity only.
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, delay: 0.5, ease: EASE_OUT }}
      />
    </svg>
  );
}

/** A report page with a highlighted line and a speech tail: "ask what you still want to know". */
export function ResearchArt() {
  const still = useStill();
  const lines = [120, 150, 96, 138];
  return (
    <svg viewBox="0 0 180 80" className={ART} aria-hidden>
      <rect x="1" y="1" width="110" height="78" fill="none" stroke="currentColor" strokeWidth="2" />
      {lines.map((w, i) => (
        <motion.rect
          key={i} x="12" y={14 + i * 15} width={w * 0.78} height="7"
          className={i === 1 ? "fill-secondary" : "fill-border"}
          style={{ transformOrigin: "12px 50%" }}
          initial={still ? false : { scaleX: 0 }}
          // motion-exempt: flat diagram drawn on first view; scaleX/opacity only.
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: i * 0.08, ease: EASE_OUT }}
        />
      ))}
      <motion.path
        d="M122 20h50a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4h-30l-10 9v-9h-10a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4z"
        className="fill-secondary"
        initial={still ? false : { opacity: 0 }}
        // motion-exempt: flat diagram drawn on first view; scaleX/opacity only.
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, delay: 0.5, ease: EASE_OUT }}
      />
      <circle cx="136" cy="35" r="2.5" className="fill-secondary-foreground" />
      <circle cx="148" cy="35" r="2.5" className="fill-secondary-foreground" />
      <circle cx="160" cy="35" r="2.5" className="fill-secondary-foreground" />
    </svg>
  );
}

/** Step marks for "Opening an account": a phone, an ID card, a rising line. */
export function StepArt({ step }: { step: 1 | 2 | 3 }) {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0 text-secondary" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      {step === 1 && (<><rect x="9" y="3" width="14" height="26" rx="2" /><path d="M14 25h4" /></>)}
      {step === 2 && (<><rect x="3" y="7" width="26" height="18" rx="2" /><circle cx="11" cy="15" r="3" /><path d="M18 14h8M18 19h6M7 22c1-3 7-3 8 0" /></>)}
      {step === 3 && (<><path d="M3 27h26M5 21l7-7 5 4 10-11" /><path d="M21 7h6v6" /></>)}
    </svg>
  );
}
