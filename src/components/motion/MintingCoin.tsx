import { motion } from "motion/react";
import { BRAND_INK, BRAND_SILVER, BRAND_SILVER_DARK, R_FULL } from "@/components/brand-paths.generated";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";

const TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = (i / 72) * Math.PI * 2;
  return { x1: 32 + 28.4 * Math.cos(a), y1: 32 + 28.4 * Math.sin(a), x2: 32 + 31 * Math.cos(a), y2: 32 + 31 * Math.sin(a) };
});

/**
 * The coin mark being struck: the reeding runs round the rim, the inner ring closes and
 * the R settles, in about 0.9s. Plays once when it enters view; with reduced motion it
 * is simply the finished coin.
 */
export default function MintingCoin({ size = 96, title }: { size?: number; title?: string }) {
  const reduced = usePrefersReducedMotion();
  const a11y = title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true as const };
  if (reduced) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" {...a11y}>
        <circle cx="32" cy="32" r="31" fill={BRAND_SILVER} />
        {TICKS.map((t, i) => <line key={i} {...t} stroke={BRAND_SILVER_DARK} strokeWidth="0.9" />)}
        <circle cx="32" cy="32" r="26.6" fill="none" stroke={BRAND_INK} strokeWidth="1.3" />
        <path d={R_FULL} fill={BRAND_INK} />
      </svg>
    );
  }
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      initial="blank"
      whileInView="struck"
      viewport={{ once: true, amount: 0.6 }}
      {...a11y}
    >
      <motion.circle
        cx="32" cy="32" r="31" fill={BRAND_SILVER}
        // Motion sizes SVG transforms against each shape's own box, so the default
        // origin is the coin's centre; a "32px 32px" origin would count from the box corner.
        variants={{ blank: { scale: 0.92, opacity: 0 }, struck: { scale: 1, opacity: 1, transition: { duration: 0.35, ease: EASE_OUT } } }}
        
      />
      <motion.g variants={{ blank: {}, struck: { transition: { staggerChildren: 0.006, delayChildren: 0.18 } } }}>
        {TICKS.map((t, i) => (
          <motion.line
            key={i} {...t} stroke={BRAND_SILVER_DARK} strokeWidth="0.9"
            variants={{ blank: { opacity: 0 }, struck: { opacity: 1, transition: { duration: 0.12 } } }}
          />
        ))}
      </motion.g>
      <motion.circle
        cx="32" cy="32" r="26.6" fill="none" stroke={BRAND_INK} strokeWidth="1.3"
        variants={{ blank: { pathLength: 0 }, struck: { pathLength: 1.02, transition: { duration: 0.5, delay: 0.3, ease: EASE_OUT } } }}
        style={{ rotate: -90 }}
      />
      <motion.path
        d={R_FULL} fill={BRAND_INK}
        variants={{ blank: { opacity: 0, scale: 1.08 }, struck: { opacity: 1, scale: 1, transition: { duration: 0.4, delay: 0.55, ease: EASE_OUT } } }}
        
      />
    </motion.svg>
  );
}
