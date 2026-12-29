import { supabase } from "@/integrations/supabase/client";
import { allPages } from "../../supabase/functions/_shared/paging";

/** Reads and wording for nse_credit_ratings: what listed companies filed with NSE about their debt ratings. */

export type RatingRow = {
  app_id: string; isin: string; symbol: string | null; company: string; agency: string | null;
  rating: string; outlook: string | null; action: string; rating_date: string;
  prev_rating: string | null; prev_agency: string | null; broadcast_at: string; xbrl_url: string | null;
};
export type LinkedRow = RatingRow & { link: string | null };
export type Listed = { symbol: string; name: string; isin: string | null };
export type Move = "raised" | "lowered";
export type ActionFilter = "all" | Move | "revised" | "reaffirmed" | "assigned" | "withdrawn";
export type Line = LinkedRow & { key: string; securities: number; unnumbered: boolean; move: Move | null };

export const WINDOW_DAYS = 30;
const DAY = 86_400_000;
const IST = 19_800_000;
const COLUMNS = "app_id,isin,symbol,company,agency,rating,outlook,action,rating_date,prev_rating,prev_agency,broadcast_at,xbrl_url";

const LONG = ["AAA", "AA+", "AA", "AA-", "A+", "A", "A-", "BBB+", "BBB", "BBB-", "BB+", "BB", "BB-", "B+", "B", "B-", "C+", "C", "C-", "D"];
const SHORT = ["A1+", "A1", "A2+", "A2", "A3+", "A3", "A4+", "A4"];
const GRADE = /^(?:CRISIL|CARE|IND|\[ICRA\]|ICRA|ACUITE|IVR)?\s*(PP[- ]?MLD)?\s*([ABCD][ABCD1-4]{0,2}[+-]?)\s*(\((?:CE|SO)\))?$/;

/** Where a filed rating sits on its own scale. Null when the text is not plainly one grade. */
export function gradeOf(rating: string): { scale: string; rank: number } | null {
  const text = rating.toUpperCase().replace(/\/(STABLE|POSITIVE|NEGATIVE)$/, "").replace(/\s*\((SINGLE|DOUBLE|TRIPLE)[^)]*\)$/, "").trim();
  const found = GRADE.exec(text);
  if (!found) return null;
  const [, linked, grade, structure] = found;
  const short = SHORT.indexOf(grade);
  const long = LONG.indexOf(grade);
  if (short < 0 && long < 0) return null;
  const scale = [short >= 0 ? "short" : "long", linked ? "mld" : "", structure ?? ""].filter(Boolean).join(" ");
  return { scale, rank: short >= 0 ? short : long };
}

/** Raised or lowered, only for a revision by the same agency on the same scale. */
export function direction(r: Pick<RatingRow, "action" | "agency" | "prev_agency" | "rating" | "prev_rating">): Move | null {
  if (r.action !== "revised" || !r.agency || r.agency !== r.prev_agency || !r.prev_rating) return null;
  const now = gradeOf(r.rating);
  const before = gradeOf(r.prev_rating);
  if (!now || !before || now.scale !== before.scale || now.rank === before.rank) return null;
  return now.rank < before.rank ? "raised" : "lowered";
}

// Filers type placeholders such as ISINPROPOSED or XXX000X00000 before a number is given.
const isIsin = (isin: string): boolean => /^IN[A-Z0-9]{9}\d$/.test(isin);
export const countSecurities = (isins: readonly string[]): number => new Set(isins.filter(isIsin)).size;

/** One line for each company, agency, date, action and rating, newest rating date first. */
export function groupLines(rows: readonly LinkedRow[] | readonly RatingRow[]): Line[] {
  const groups = new Map<string, LinkedRow[]>();
  for (const r of rows) {
    const earlier = r.action === "revised" ? r.prev_rating : "";
    const key = [r.company, r.agency, r.rating_date, r.action, r.rating, r.outlook, earlier].join("|");
    const row = { link: null, ...r };
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const lines = [...groups].map(([key, group]) => {
    const latest = group.reduce((a, b) => (b.broadcast_at > a.broadcast_at ? b : a));
    const securities = countSecurities(group.map((r) => r.isin));
    return { ...latest, key, securities, unnumbered: group.some((r) => !isIsin(r.isin)), move: direction(latest) };
  });
  return lines.sort((a, b) => b.rating_date.localeCompare(a.rating_date) || b.broadcast_at.localeCompare(a.broadcast_at) || a.company.localeCompare(b.company));
}

export function matches(line: Line, action: ActionFilter, agency: string): boolean {
  if (agency && line.agency !== agency) return false;
  if (action === "all") return true;
  if (action === "raised" || action === "lowered") return line.move === action;
  return line.action === action;
}

export const outlookText = ({ outlook }: Pick<RatingRow, "outlook">): string | null =>
  outlook && /^(stable|positive|negative|developing)$/i.test(outlook) ? outlook : null;

export const istDay = (ms: number): string => new Date(ms + IST).toISOString().slice(0, 10);
export const daysBefore = (days: number, now: number): string => istDay(now - days * DAY);

/** The nth block of days back from today, by the date a filing reached NSE. */
export const windowOf = (page: number, now: number): { from: string; to: string | null } => ({
  from: daysBefore((page + 1) * WINDOW_DAYS, now),
  to: page === 0 ? null : daysBefore(page * WINDOW_DAYS, now),
});

const issuerCode = (isin: string | null): string | null => (isin && isIsin(isin) && isin.startsWith("INE") ? isin.slice(0, 7) : null);
const only = (symbols: readonly string[]): string | null => (new Set(symbols).size === 1 ? symbols[0] : null);

/** The share page for each row: a held symbol, else the one listed company with the ISIN's issuer code, else the exact name. */
export function linkSymbols(rows: readonly RatingRow[], listed: readonly Listed[]): LinkedRow[] {
  const held = new Set(listed.map((s) => s.symbol));
  return rows.map((r) => {
    if (r.symbol && held.has(r.symbol)) return { ...r, link: r.symbol };
    const code = issuerCode(r.isin);
    const byCode = code ? only(listed.filter((s) => issuerCode(s.isin) === code).map((s) => s.symbol)) : null;
    const name = r.company.toLowerCase();
    return { ...r, link: byCode ?? only(listed.filter((s) => s.name.toLowerCase() === name).map((s) => s.symbol)) };
  });
}

const table = (name: string) => supabase.from(name as never) as ReturnType<typeof supabase.from>;
const ratings = () => table("nse_credit_ratings").select(COLUMNS);
const ordered = (query: ReturnType<typeof ratings>) => query.order("broadcast_at", { ascending: false }).order("app_id").order("isin");

/** What is safe to put inside a quoted PostgREST filter. */
export const searchTerm = (raw: string): string => raw.replace(/[^\p{L}\p{N} &.()'-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);

const chunks = <T,>(list: readonly T[], size = 40): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Only the listed companies these rows could point to, so the whole list is never downloaded. */
async function listedFor(rows: readonly RatingRow[]): Promise<Listed[]> {
  const terms = [...new Set(rows.flatMap((r) => {
    const code = issuerCode(r.isin);
    const name = searchTerm(r.company);
    return [
      r.symbol && /^[A-Z0-9&-]+$/.test(r.symbol) ? `symbol.eq."${r.symbol}"` : "",
      code ? `isin.like.${code}*` : "",
      name ? `name.ilike."${name}"` : "",
    ].filter(Boolean);
  }))];
  const found = await Promise.all(chunks(terms).map((some) =>
    allPages<Listed>((from, to) => table("nse_securities").select("symbol,name,isin").or(some.join(",")).order("symbol").range(from, to) as never)));
  return found.flat();
}

const linked = async (rows: readonly RatingRow[]): Promise<LinkedRow[]> => linkSymbols(rows, await listedFor(rows));

export async function loadWindow(page: number, now = Date.now()): Promise<LinkedRow[]> {
  const { from, to } = windowOf(page, now);
  return linked(await allPages<RatingRow>((start, end) => {
    const since = ratings().gte("broadcast_at", `${from}T00:00:00+05:30`);
    return ordered(to ? since.lt("broadcast_at", `${to}T00:00:00+05:30`) : since).range(start, end) as never;
  }));
}

/** Every filing held for companies whose name or symbol holds the text. */
export async function loadCompany(term: string): Promise<LinkedRow[]> {
  return linked(await allPages<RatingRow>((start, end) =>
    ordered(ratings().or(`company.ilike."*${term}*",symbol.ilike."*${term}*"`)).range(start, end) as never));
}

/** The day the oldest filing held reached NSE, or null when there is none. */
export async function loadFirstDay(): Promise<string | null> {
  const { data, error } = await table("nse_credit_ratings").select("broadcast_at").order("broadcast_at").limit(1);
  if (error) throw new Error(error.message);
  const [first] = (data ?? []) as unknown as { broadcast_at: string }[];
  return first ? istDay(Date.parse(first.broadcast_at)) : null;
}
