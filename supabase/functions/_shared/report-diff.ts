// What moved between a stock's previous AI report and today's. Computed from the
// quant-engine scores, which are deterministic, so a change here is a change in
// the data rather than in how a model happened to phrase it. No verdicts or
// targets: the site gives no calls (research-only.ts).

// deno-lint-ignore no-explicit-any
type Sd = any;

export type ReportChanges = { since: string; items: string[] };

const SCORE_MOVE = 3;

export function reportChanges(
  prev: { sd: Sd; price: number | null; createdAt: string } | null,
  next: { sd: Sd; price: number | null },
): ReportChanges | null {
  if (!prev?.sd) return null;
  const a = prev.sd, b = next.sd;
  const items: string[] = [];

  const moved = (label: string, x: unknown, y: unknown) => {
    if (typeof x !== "number" || typeof y !== "number" || Math.abs(y - x) < SCORE_MOVE) return;
    items.push(`${label} ${y > x ? "rose" : "fell"} from ${Math.round(x)} to ${Math.round(y)}`);
  };
  moved("Composite score", a.sentiment_score, b.sentiment_score);
  moved("Technical score", a.score_breakdown?.technical, b.score_breakdown?.technical);
  moved("Fundamental score", a.score_breakdown?.fundamental, b.score_breakdown?.fundamental);
  if (prev.price && next.price) {
    const pct = ((next.price - prev.price) / prev.price) * 100;
    if (Math.abs(pct) >= 0.1) items.push(`Price ${pct > 0 ? "up" : "down"} ${Math.abs(pct).toFixed(1)}% since then (₹${prev.price} → ₹${next.price})`);
  }
  return { since: prev.createdAt, items: items.length ? items : ["No material change in the scores"] };
}
