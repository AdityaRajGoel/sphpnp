import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** US drug approvals and recalls of Indian listed companies (us_drug_records), filled by sync-us-drugs. */
export type UsDrugRow = { kind: "approval" | "recall"; ref: string; symbol: string; day: string; product: string; detail: string | null; firm: string; class: string; event: string | null; open: boolean };
/** Products recalled together, as one. */
export type UsRecall = UsDrugRow & { others: number };
export type UsDrugs = { approvals: UsDrugRow[]; recalls: UsRecall[] };

const COLUMNS = "kind,ref,symbol,day,product,detail,firm,class,event,open";
const APPLICATIONS: Record<string, string> = { ANDA: "Generic", NDA: "New drug application", BLA: "Biological medicine" };
export const applicationKind = (code: string): string => APPLICATIONS[code] ?? code;

/** The regulator's three classes, in its own words shortened. */
const CLASSES: Record<string, string> = {
  "Class I": "Class I, could cause serious harm or death", "Class II": "Class II, harm is temporary or unlikely to be serious", "Class III": "Class III, unlikely to cause harm",
};
export const recallClass = (name: string): string => CLASSES[name] ?? "Not classified yet";

export function gather(rows: readonly UsDrugRow[]): UsDrugs {
  const events = new Map<string, UsRecall>();
  for (const r of rows.filter((row) => row.kind === "recall")) {
    const key = `${r.symbol}:${r.event ?? r.ref}`, held = events.get(key);
    // The most serious class stands for them all; the names sort that way, "Not Yet Classified" last.
    events.set(key, held ? { ...held, others: held.others + 1, class: r.class < held.class ? r.class : held.class, open: held.open || r.open } : { ...r, others: 0 });
  }
  return { approvals: rows.filter((r) => r.kind === "approval"), recalls: [...events.values()] };
}

const monthsBack = (n: number, now: Date): string => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, now.getUTCDate())).toISOString().slice(0, 10);
export const yearAgo = (now = new Date()): string => monthsBack(12, now);

export type UsDrugCount = { symbol: string; approvals: number; before: number; recalls: number };
/** Each company's last twelve months beside the twelve before, most approvals first. */
export function countByCompany(rows: readonly UsDrugRow[], now = new Date()): UsDrugCount[] {
  const since = monthsBack(12, now), earlier = monthsBack(24, now);
  const { approvals, recalls } = gather(rows);
  return [...new Set(rows.map((r) => r.symbol))].map((symbol) => {
    const own = approvals.filter((r) => r.symbol === symbol);
    return { symbol, approvals: own.filter((r) => r.day > since).length, before: own.filter((r) => r.day > earlier && r.day <= since).length, recalls: recalls.filter((r) => r.symbol === symbol && r.day > since).length };
  }).filter((c) => c.approvals + c.before + c.recalls > 0).sort((a, b) => b.approvals - a.approvals || a.symbol.localeCompare(b.symbol));
}

const read = (narrow: { symbol?: string; since?: string }) => allPages<UsDrugRow>((from, to) => {
  let q = supabase.from("us_drug_records" as never).select(COLUMNS);
  if (narrow.symbol) q = q.eq("symbol", narrow.symbol);
  if (narrow.since) q = q.gt("day", narrow.since);
  return q.order("day", { ascending: false }).order("kind").order("ref").range(from, to) as never;
});

export const loadCompanyDrugs = async (symbol: string): Promise<UsDrugs> => gather(await read({ symbol }));
export const loadAllDrugs = (now = new Date()): Promise<UsDrugRow[]> => read({ since: monthsBack(24, now) });

/** Company names, for the page that lists them all; a symbol stands in for one that is not held. */
export async function loadNames(symbols: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase.from("nse_securities" as never).select("symbol,name").in("symbol", symbols);
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as unknown as { symbol: string; name: string }[]).map((r) => [r.symbol, r.name.replace(/\s+(?:limited|ltd\.?)$/i, "")]));
}

/** The regulator's own page for an application, from its number ("ANDA219811"). */
export const applicationUrl = (ref: string): string | null => {
  const number = /^(?:ANDA|NDA|BLA)(\d+)$/.exec(ref)?.[1];
  return number ? `https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=${number}` : null;
};
