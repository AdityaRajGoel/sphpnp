import { BRAND } from "@/config/brand";
import {
  BRAND_INK, BRAND_SILVER, BRAND_SILVER_DARK, BRAND_SILVER_LIGHT, COIN_TICKS, R_FULL, R_SMALL, WORDMARK,
} from "@/components/brand-paths.generated";

/**
 * The Rajat Finance coin and wordmark, as outlined paths from scripts/build-logo.mjs.
 * Rajat is silver, and the rupee began as a silver coin: the mark is that coin, with
 * a reeded edge and a Garamond R. Under 40px the reeding is lost, so the small mark
 * (ink disc, silver R) takes over.
 */
export const BrandMark = ({ size = 40, title }: { size?: number; title?: string }) => {
  const a11y = title ? { role: "img" as const, "aria-label": title } : { "aria-hidden": true as const };
  if (size < 40) {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0" {...a11y}>
        <circle cx="32" cy="32" r="32" fill={BRAND_SILVER} />
        <circle cx="32" cy="32" r="28" fill={BRAND_INK} />
        <path d={R_SMALL} fill={BRAND_SILVER_LIGHT} />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0" {...a11y}>
      <circle cx="32" cy="32" r="31" fill={BRAND_SILVER} />
      <path d={COIN_TICKS} stroke={BRAND_SILVER_DARK} strokeWidth="0.9" fill="none" />
      <circle cx="32" cy="32" r="26.6" fill="none" stroke={BRAND_INK} strokeWidth="1.3" />
      <path d={R_FULL} fill={BRAND_INK} />
    </svg>
  );
};

/** The name as outlined Garamond; `height` sets its cap-to-descender height in px. */
export const BrandWordmark = ({ height = 22, tone = "default" }: { height?: number; tone?: "default" | "inverse" }) => (
  <svg
    height={height}
    width={Math.round(height * WORDMARK.ratio)}
    viewBox={WORDMARK.viewBox}
    className={tone === "inverse" ? "fill-white" : "fill-ink dark:fill-white"}
    role="img"
    aria-label={BRAND.name}
  >
    <path d={WORDMARK.d} />
  </svg>
);

type Props = {
  variant?: "full" | "mark";
  tone?: "default" | "inverse";
  className?: string;
  /** The mark's size in px; the wordmark is set to about 0.55 of it. */
  size?: number;
};

const BrandLogo = ({ variant = "full", tone = "default", className = "", size = 40 }: Props) => {
  if (variant === "mark") return <BrandMark size={size} title={BRAND.name} />;
  return (
    <span className={`inline-flex items-center gap-3 ${className}`}>
      <BrandMark size={size} />
      <BrandWordmark height={Math.round(size * 0.56)} tone={tone} />
    </span>
  );
};

export default BrandLogo;
