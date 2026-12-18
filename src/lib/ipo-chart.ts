export type GmpTickKind = "year" | "month" | "day" | "time";

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const CLOCK = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" });

/**
 * X-axis label for the GMP history chart. Observations come several times a day, so the axis
 * reads in days ("21 Oct"); intraday ticks are blank unless the whole chart is one day.
 */
export function gmpTickLabel(seconds: number, kind: GmpTickKind, singleDay = false): string {
  const date = new Date(seconds * 1000);
  if (kind !== "time") return DAY.format(date);
  return singleDay ? CLOCK.format(date) : "";
}
