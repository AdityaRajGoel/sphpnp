import { Link } from "react-router-dom";
import { fullDate } from "@/components/sectors/format";
import { fortnightStart, sectorPageFor, signedNet } from "@/lib/fpi-sector-history";

const STEPS = [
  "bg-blue-50 dark:bg-blue-950/30", "bg-blue-100 dark:bg-blue-950/80", "bg-blue-200 dark:bg-blue-900",
  "bg-blue-300 dark:bg-blue-800", "bg-blue-400 dark:bg-blue-700",
];

/** One blue, deeper for a bigger amount. Selling also gets a dashed edge, so direction never rests on colour. */
export function shade(net: number | null, biggest: number): string {
  if (net === null || biggest <= 0) return "border-2 border-transparent";
  // Square root: one very large sector would otherwise leave every other cell blank.
  const step = Math.min(STEPS.length - 1, Math.floor(Math.sqrt(Math.abs(net) / biggest) * STEPS.length));
  return `${STEPS[step]} border-2 ${net < 0 ? "border-dashed border-foreground/60" : "border-transparent"}`;
}

/** "15 Dec 26": short enough for a column head, with the year because the columns cross one. */
export const columnDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

export const shareText = (share: number | null): string => (share === null ? "Not given" : share > 0 && share < 0.05 ? "under 0.1%" : `${share.toFixed(1)}%`);
export const heldText = (cr: number | null): string => (cr === null ? "Not given" : Math.round(cr).toLocaleString("en-IN"));

export function SectorName({ name, className = "" }: { name: string; className?: string }) {
  const href = sectorPageFor(name);
  if (!href) return <span className={className}>{name}</span>;
  return <Link to={href} className={`underline decoration-muted-foreground/60 underline-offset-4 hover:text-secondary ${className}`}>{name}</Link>;
}

export const periodText = (period: readonly string[]): string =>
  `Totals add up ${period.length} fortnights, from ${fullDate(fortnightStart(period[0]))} to ${fullDate(period[period.length - 1])}.`;

export const totalClass = (net: number | null): string => (net === null ? "text-muted-foreground" : "font-semibold");
export { signedNet };
