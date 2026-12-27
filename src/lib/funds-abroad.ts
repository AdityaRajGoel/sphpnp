import { supabase } from "@/integrations/supabase/client";

/**
 * Indian mutual funds that invest in a foreign market, found by the
 * market's name in the scheme's. `find` narrows the query; `match` then settles
 * it on whole words, because a search for "US" also finds "Plus" and "Focus".
 */
type FundRule = { find: string[]; match: RegExp; not?: RegExp };
const US_WORDS = /\bUS\b|\bUSA\b|\bU\.S\.|\bNASDAQ\b|\bS&P 500\b|\bFANG\b|\bAmerican?\b/i;
const DEBT_WORDS = /\bTreasur(y|ies)\b|\bBonds?\b|\bDebt\b/i;
export const FUND_RULES: Record<string, FundRule> = {
  us: { find: ["US", "NASDAQ", "S&P 500", "FANG", "America"], match: US_WORDS, not: DEBT_WORDS },
  bonds: { find: ["US"], match: /\bUS\b.*(\bTreasur(y|ies)\b|\bBonds?\b|\bDebt\b)/i },
  japan: { find: ["Japan"], match: /\bJapan(ese)?\b/i },
  china: { find: ["China"], match: /\bChina\b/i },
  "hong-kong": { find: ["Hang Seng"], match: /\bHang Seng\b/i },
  taiwan: { find: ["Taiwan"], match: /\bTaiwan\b/i },
  "south-korea": { find: ["Korea"], match: /\bKorean?\b/i },
  europe: { find: ["Europe"], match: /\b(Pan )?Europe(an)?\b/i },
  brazil: { find: ["Brazil"], match: /\bBrazil(ian)?\b/i },
};

export type AbroadFund = { scheme_code: string; scheme_name: string; plan: string | null; nav: number; nav_date: string; ret_1y: number | null; ret_3y: number | null; ret_5y: number | null };
/** "Asia Pacific (Ex Japan)" is every market but the one named. */
const EXCLUDING = /\bEx[- ]/i;
export const fundMatches = (rule: FundRule, name: string): boolean => rule.match.test(name) && !EXCLUDING.test(name) && !rule.not?.test(name);

/** "Nippon India Japan Equity Fund - Direct Plan - Growth Option" to the part that names the fund. */
export const fundName = (name: string): string => name.replace(/\s*[-–]?\s*\(?\b(direct|growth|regular)\b.*$/i, "").replace(/[\s\-–(]+$/, "").trim() || name;

const num = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

/** The direct plans that invest in a market, by name. ETFs are not in our scheme list. */
export async function getFundsAbroad(market: string): Promise<AbroadFund[]> {
  const rule = FUND_RULES[market];
  if (!rule) return [];
  const { data, error } = await supabase
    .from("mf_schemes" as never)
    .select("scheme_code,scheme_name,plan,nav,nav_date,ret_1y,ret_3y,ret_5y")
    .or(rule.find.map((w) => `scheme_name.ilike."%${w}%"`).join(","))
    .neq("plan", "regular")
    .order("scheme_name")
    .limit(1000);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as AbroadFund[]).filter((f) => fundMatches(rule, f.scheme_name));
  const byName = new Map(rows.map((f) => [fundName(f.scheme_name), f]));
  return [...byName].map(([scheme_name, f]) => ({ ...f, scheme_name, nav: Number(f.nav), ret_1y: num(f.ret_1y), ret_3y: num(f.ret_3y), ret_5y: num(f.ret_5y) }));
}
