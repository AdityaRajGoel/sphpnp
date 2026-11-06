// Rajat Finance is an Authorised Person, not a SEBI Research Analyst or Investment
// Adviser. A report may carry data, scores and support/resistance levels, but no
// buy/sell/hold call, rating or price target. The prompts ask for none; this strips
// any that a model still writes, and those in reports cached before the change.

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

const CALL_FIELDS = ["action_verdict", "rating_label", "confidence", "analyst_consensus", "committee"];

// deno-lint-ignore no-explicit-any
type Json = any;

/** A copy of the report with every call, rating and target removed; data and levels stay. */
export function researchOnly(report: Json): Json {
  if (typeof report === "string") return stripCallSections(report);
  if (!report || typeof report !== "object") return report;
  const sd = report.structured_data;
  const cleanSd = sd && typeof sd === "object"
    ? Object.fromEntries(
        Object.entries(sd)
          .filter(([k]) => !CALL_FIELDS.includes(k))
          .map(([k, v]: [string, Json]) =>
            k === "price_targets" && v && typeof v === "object"
              ? [k, { support: v.support ?? null, resistance: v.resistance ?? null }]
              : [k, v]),
      )
    : sd;
  return {
    ...report,
    ...(typeof report.markdown_report === "string" ? { markdown_report: stripCallSections(report.markdown_report) } : {}),
    ...(sd !== undefined ? { structured_data: cleanSd } : {}),
  };
}
