import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { isPrerender } from "@/lib/prerender";

export type DonutSlice = { label: string; value: number; color: string };

const R = 40;
const CIRC = 2 * Math.PI * R;

/**
 * A ring of proportional slices that sweeps in once, the first time it is
 * seen (SVG stroke, same exemption as DrawLine). Reduced motion and the
 * prerender get the finished ring. Slices are re-based to their own total, so
 * a table that sums to 99.9% still closes the circle.
 */
export default function Donut({ slices, label, className = "size-40", children }: { slices: DonutSlice[]; label: string; className?: string; children?: React.ReactNode }) {
  const still = usePrefersReducedMotion() || isPrerender();
  const shown = slices.filter((s) => s.value > 0);
  const total = shown.reduce((a, s) => a + s.value, 0);
  if (total <= 0) return null;
  let offset = 0;
  return (
    <div className={`relative shrink-0 ${className}`} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={R} fill="none" stroke="hsl(var(--muted))" strokeWidth="14" />
        {shown.map((s, i) => {
          const len = (s.value / total) * CIRC;
          const gap = shown.length > 1 ? Math.min(1.2, len / 3) : 0;
          const start = offset;
          offset += len;
          return (
            <motion.circle
              key={s.label} cx="50" cy="50" r={R} fill="none" stroke={s.color} strokeWidth="14"
              strokeDasharray={`${Math.max(len - gap, 0.1)} ${CIRC}`} strokeDashoffset={-start}
              initial={still ? false : { opacity: 0 }}
              // motion-exempt: SVG stroke reveal; no preset equivalent.
              whileInView={{ opacity: 1 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.5, delay: i * 0.12, ease: EASE_OUT }}
            />
          );
        })}
      </svg>
      {children && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>}
    </div>
  );
}
