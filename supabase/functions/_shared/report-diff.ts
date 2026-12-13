// What moved between a stock's previous AI report and today's: the price and the
// computed support and resistance levels, which come from the data, not from how
// a model happened to phrase it. No scores, verdicts or targets (research-only.ts).

// deno-lint-ignore no-explicit-any
type Sd = any;

export type ReportChanges = { since: string; items: string[] };

export function reportChanges(
  prev: { sd: Sd; price: number | null; createdAt: string } | null,
  next: { sd: Sd; price: number | null },
): ReportChanges | null {
  if (!prev?.sd) return null;
  const items: string[] = [];
  const level = (label: string, x: unknown, y: unknown) => {
    if (typeof x === "number" && typeof y === "number" && x > 0 && y > 0 && x !== y) items.push(`${label} level moved from ₹${x} to ₹${y}`);
  };
  level("Support", prev.sd.price_targets?.support, next.sd.price_targets?.support);
  level("Resistance", prev.sd.price_targets?.resistance, next.sd.price_targets?.resistance);
  if (prev.price && next.price) {
    const pct = ((next.price - prev.price) / prev.price) * 100;
    if (Math.abs(pct) >= 0.1) items.push(`Price ${pct > 0 ? "up" : "down"} ${Math.abs(pct).toFixed(1)}% since then (₹${prev.price} → ₹${next.price})`);
  }
  return { since: prev.createdAt, items: items.length ? items : ["No material change in price or levels"] };
}
