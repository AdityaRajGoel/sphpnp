import { supabase } from "@/integrations/supabase/client";
import { shortDate } from "@/lib/market-data";

/**
 * What a company did with the money it raised. After an IPO, rights, preferential or QIP issue it
 * must tell the exchange each quarter whether the money went where the offer document said; for the
 * larger issues an independent monitoring agency (usually a rating agency) reports on it too.
 */
type RawFiling = { news_id: string; subject: string | null; summary: string | null; attachment_url: string | null; published_at: string | null };
export type MoneyReport = { id: string; kind: "agency" | "company"; quarter: string | null; url: string; published_at: string };

const AGENCY = /monitoring agency/i;
const STATEMENT = /\bstatement (?:of|on) (?:\w+ )?(?:deviation|variation)|\bdeviation.{0,40}(?:funds?|proceeds|issue|regulation 32)|\bregulation 32\b/i;
const EXCHANGE_FILE = /^https:\/\/(?:www\.)?bseindia\.com\//;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const NUMERIC = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/;
const DAY_FIRST = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Z][a-z]{2})[a-z]*,?\s+(\d{4})\b/i;
const MONTH_FIRST = /\b([A-Z][a-z]{2})[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i;
/** Quarters end on these days only, so a letter's own date is never taken for one. */
const QUARTER_ENDS = new Set(["03-31", "06-30", "09-30", "12-31"]);

function quarterIn(text: string): string | null {
  const iso = (y: string, m: number, d: string) => (m >= 1 && QUARTER_ENDS.has(`${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`) ? `${y}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}` : null);
  const n = NUMERIC.exec(text), a = DAY_FIRST.exec(text), b = MONTH_FIRST.exec(text);
  const found = (n && iso(n[3], Number(n[2]), n[1]))
    ?? (a && iso(a[3], MONTHS.indexOf(a[2].toLowerCase()) + 1, a[1]))
    ?? (b && iso(b[3], MONTHS.indexOf(b[1].toLowerCase()) + 1, b[2]));
  return found ? shortDate(found) : null;
}

export function moneyReports(rows: RawFiling[]): MoneyReport[] {
  const seen = new Set<string>();
  return rows
    .flatMap((r): MoneyReport[] => {
      const text = `${r.subject ?? ""} ${r.summary ?? ""}`;
      const kind = AGENCY.test(text) ? "agency" : STATEMENT.test(text) ? "company" : null;
      if (!kind || !r.published_at || !r.attachment_url || !EXCHANGE_FILE.test(r.attachment_url)) return [];
      return [{ id: r.news_id, kind, quarter: quarterIn(text), url: r.attachment_url, published_at: r.published_at }];
    })
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .filter((r) => {
      const key = `${r.kind}:${r.published_at.slice(0, 10)}`;
      return seen.has(key) ? false : Boolean(seen.add(key));
    });
}

/** The reports one listed company has filed, newest first. */
export async function loadMoneyReports(symbol: string): Promise<MoneyReport[]> {
  const { data, error } = await (supabase.from("bse_announcements" as never) as ReturnType<typeof supabase.from>)
    .select("news_id,subject,summary,attachment_url,published_at")
    .eq("symbol", symbol.toUpperCase())
    .or("subject.ilike.*monitoring agency*,subject.ilike.*deviation*,summary.ilike.*monitoring agency*,summary.ilike.*deviation*")
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return moneyReports((data ?? []) as unknown as RawFiling[]);
}
