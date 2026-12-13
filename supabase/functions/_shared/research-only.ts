// Rajat Finance is an Authorised Person, not a SEBI Research Analyst or Investment
// Adviser. A report may carry data and support/resistance levels, but no score,
// buy/sell/hold call, rating or price target. The prompts ask for none; this strips
// any that a model still writes, and those in reports cached before the change:
// call sections and fields, score fields, and any line, sentence or list item
// whose wording makes a call.

// A heading that opens a call: "### Verdict", "### 📊 Trade Setup", "## Recommendation".
const CALL_HEADING = /^(#{1,6})\s*[^\p{L}\n]*(verdict|trade setup|recommendation|price targets?)\b/iu;
const HEADING = /^(#{1,6})\s/;

/** Drops each call section and its subsections, up to the next heading of the same or a higher level. */
export function stripCallSections(md: string): string {
  const out: string[] = [];
  let skipLevel = 0;
  for (const line of md.split("\n")) {
    const heading = HEADING.exec(line);
    if (skipLevel && heading && heading[1].length <= skipLevel) skipLevel = 0;
    if (!skipLevel) {
      const call = CALL_HEADING.exec(line);
      if (call) skipLevel = call[1].length;
      else out.push(line);
    }
  }
  return out.join("\n").trim();
}

const CALL_FIELDS = [
  "action_verdict", "rating_label", "confidence", "analyst_consensus", "committee",
  "sentiment_score", "momentum_score", "insights", "score_breakdown",
];

/**
 * Wording that makes a call, a rating or a target. Factual uses survive:
 * "buyback", "promoters bought", "credit rating", "holds 50%".
 */
export const CALL_WORDING = new RegExp([
  "\\b(strong|outright)\\s+(buy|sell)\\b",
  "\\b(buy|sell|accumulate)\\s+(call|rating|recommendation|signal|on dips|on declines|at|near|around|below|above)\\b",
  "\\b(hold|reduce|add)\\s+(call|rating|recommendation)\\b",
  "\\b(buying|selling|entry|exit) (opportunity|point|price|level|zone)s?\\b",
  "\\b(target price|price target|upside target|stop[- ]?loss)s?\\b",
  "\\b(undervalued|overvalued|under-valued|over-valued|multibagger|outperform|underperform)\\b",
  "\\b(should|could|may|might) (consider )?(buy|sell|accumulate|book profits?|invest)\\b",
  "\\b(good|right|ideal) time to (buy|sell|invest|enter|exit)\\b",
  "\\b(we|i) (recommend|rate|suggest)\\b",
  "\\bnot a (buy|sell)\\b",
].join("|"), "i");

/** Drops each line that makes a call; in a prose line only the offending sentences go. */
export function stripCallWording(md: string): string {
  return md.split("\n").flatMap((line) => {
    if (!CALL_WORDING.test(line)) return [line];
    if (/^\s*([-*+]|\d+\.|\|)/.test(line) || HEADING.test(line)) return [];
    const kept = line.split(/(?<=[.!?])\s+/).filter((sentence) => !CALL_WORDING.test(sentence)).join(" ");
    return kept.trim() ? [kept] : [];
  }).join("\n").trim();
}

const cleanList = (v: Json) => (Array.isArray(v) ? v.filter((x) => typeof x !== "string" || !CALL_WORDING.test(x)) : v);
const LIST_FIELDS = ["bullish_signals", "bearish_signals", "technical_signals"];

// deno-lint-ignore no-explicit-any
type Json = any;

/** A copy of the report with every call, rating and target removed; data and levels stay. */
export function researchOnly(report: Json): Json {
  if (typeof report === "string") return stripCallWording(stripCallSections(report));
  if (!report || typeof report !== "object") return report;
  const sd = report.structured_data;
  const cleanSd = sd && typeof sd === "object"
    ? Object.fromEntries(
        Object.entries(sd)
          .filter(([k]) => !CALL_FIELDS.includes(k))
          .map(([k, v]: [string, Json]) =>
            k === "price_targets" && v && typeof v === "object"
              ? [k, { support: v.support ?? null, resistance: v.resistance ?? null }]
              : LIST_FIELDS.includes(k) ? [k, cleanList(v)] : [k, v]),
      )
    : sd;
  return {
    ...report,
    ...(typeof report.markdown_report === "string" ? { markdown_report: stripCallWording(stripCallSections(report.markdown_report)) } : {}),
    ...(sd !== undefined ? { structured_data: cleanSd } : {}),
  };
}
