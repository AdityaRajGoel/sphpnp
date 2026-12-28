import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { SurveillanceFlag } from "@/lib/market-data";

/**
 * /surveillance: NSE's Additional Surveillance Measure (ASM) and Graded
 * Surveillance Measure (GSM) lists, from surveillance_flags (replaced on every
 * sync, so it is the current list only; as_of is the NSE file's date, not the
 * date a stock first entered the list).
 */

export type Measure = "asm_long" | "asm_short" | "gsm";
export type MeasureFilter = "all" | Measure;
export type SurveillanceRow = { symbol: string; measure: Measure; stage: string; detail: string; asOf: string | null };

export const MEASURE_LABEL: Record<Measure, string> = { asm_long: "Long-term ASM", asm_short: "Short-term ASM", gsm: "GSM" };
export const MEASURE_FILTERS: { id: MeasureFilter; label: string }[] = [
  { id: "all", label: "All" }, { id: "asm_long", label: MEASURE_LABEL.asm_long }, { id: "asm_short", label: MEASURE_LABEL.asm_short }, { id: "gsm", label: MEASURE_LABEL.gsm },
];

const ROMAN: Record<string, number> = { "0": 0, I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };

/** GSM rows carry NSE's list code in `stage` (e.g. "LXII"); the real stage is named inside the description. */
export function gsmStage(detail: string | null): string {
  const m = detail?.match(/(?:GSM|Graded Surveillance Measure\s*-)\s+stage\s+([IVX]+|\d+)/i);
  return m ? m[1].toUpperCase() : "0";
}

/** Numeric rank of a stage label ("Stage II", "IV", "0") for sorting; unknown ranks last. */
export function stageRank(stage: string | null | undefined): number {
  const key = (stage ?? "").replace(/^stage\s+/i, "").trim().toUpperCase();
  return key in ROMAN ? ROMAN[key] : 99;
}

export function toRows(flags: SurveillanceFlag[]): SurveillanceRow[] {
  return flags.flatMap((f) => {
    if (f.flag !== "asm_long" && f.flag !== "asm_short" && f.flag !== "gsm") return [];
    const stage = f.flag === "gsm" ? gsmStage(f.detail) : (f.stage ?? "").replace(/^stage\s+/i, "") || "—";
    return [{ symbol: f.symbol, measure: f.flag, stage, detail: f.detail ?? "", asOf: f.as_of }];
  });
}

/**
 * What NSE's description says beyond the measure and stage already in their own columns:
 * "ESM Stage I and GSM Stage 0" is also on the ESM list; "Graded Surveillance Measure - Stage I" adds nothing.
 */
export function alsoFor(detail: string): string {
  if (/^(?:graded|(?:long|short) term additional) surveillance measure[^-]*- stage [ivx\d]+$/i.test(detail) || /^shortlisted under/i.test(detail)) return "";
  return detail.replace(/\s+and GSM stage \d+$/i, "").replace(/\bIBC\b(?! \)|\))/g, "insolvency (IBC)").trim();
}

export type SurveillanceFilters = { measure: MeasureFilter; stage: string; q: string };

export function filterRows(rows: SurveillanceRow[], f: SurveillanceFilters, names: ReadonlyMap<string, string> = new Map()): SurveillanceRow[] {
  const q = f.q.trim().toUpperCase();
  return rows
    .filter((r) => (f.measure === "all" || r.measure === f.measure) && (f.stage === "all" || r.stage === f.stage) && (!q || r.symbol.includes(q) || (names.get(r.symbol) ?? "").toUpperCase().includes(q)))
    .sort((a, b) => stageRank(b.stage) - stageRank(a.stage) || a.symbol.localeCompare(b.symbol));
}

export const stagesOf = (rows: SurveillanceRow[]): string[] =>
  [...new Set(rows.map((r) => r.stage))].sort((a, b) => stageRank(a) - stageRank(b));

export function fetchSurveillance(): Promise<SurveillanceRow[]> {
  return allPages<SurveillanceFlag>((a, b) =>
    (supabase.from("surveillance_flags" as never) as ReturnType<typeof supabase.from>)
      .select("*").in("flag", ["asm_long", "asm_short", "gsm"]).order("symbol").range(a, b) as unknown as PromiseLike<{ data: SurveillanceFlag[] | null; error: { message: string } | null }>,
  ).then(toRows);
}
