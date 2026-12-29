/**
 * Companies listed outside the US that also report to the US regulator: Toyota, HSBC, Rio Tinto.
 * The regulator's list has their American ticker and not the one at home, so they are found by name
 * and then checked against what they file. Pure; sync-sec does the network.
 */
import { YEARLY } from "./sec-filings.ts";

export interface ForeignCandidate { symbol: string; market: string; cik: number }

/** A bank registered certificates for the share; the company itself reports nothing. */
const CERTIFICATES = /\/\s*ADR\b/i;
const LEGAL_FORM = /\b(?:the|inc|incorporated|corp|corporation|co|company|companies|ltd|limited|plc|public|sa|se|ag|nv|ab|asa|as|spa|holdings?|group|grupo|kgaa|oyj|publ|sab|de|cv|bhd|berhad|tbk|pt|pcl|aktiengesellschaft)\b/g;
/** Dropped when only the filer has it ("Vodafone Group"). When only we have it, it is another company: Ferrari Group carries parcels. */
const GROUP = /\b(?:group|grupo|holdings?)\b/i;
const RECENT_YEARS = 1.6, YEAR_MS = 365.25 * 86_400_000;
/** The regulator's words for a market where they differ from ours. */
const HOME: Record<string, string> = { uk: "united kingdom", "south-korea": "korea" };

/** "RIO TINTO PLC" and "Rio Tinto" are one name; so are "S.A.B. de C.V." and nothing. */
const plainName = (name: string): string =>
  name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\/.*$/, "").replace(/['.]/g, "").replace(/&/g, " ").replace(/[^a-z0-9]+/g, " ").replace(/\band\b/g, " ").replace(LEGAL_FORM, " ").replace(/\s+/g, " ").trim();

/** Names that fit two filers: the London and the Melbourne company, the bank and its parent, an empty namesake. */
const KNOWN: Record<string, number> = { "RIO.L": 863064, "RIO.AX": 887028, "UBSG.SW": 1610520, "BN.TO": 1001085 };

type Filers = Map<string, { numbers: Set<number>; isGroup: boolean }>;
function filersByName(list: unknown): Filers {
  const table = list as { fields?: unknown; data?: unknown } | null, byName: Filers = new Map();
  if (!Array.isArray(table?.fields) || !Array.isArray(table.data)) return byName;
  const [cik, name] = [table.fields.indexOf("cik"), table.fields.indexOf("name")];
  for (const row of table.data as unknown[][]) {
    const number = row[cik], title = row[name];
    if (typeof number !== "number" || typeof title !== "string" || CERTIFICATES.test(title)) continue;
    const key = plainName(title), held = byName.get(key);
    byName.set(key, { numbers: new Set([...(held?.numbers ?? []), number]), isGroup: GROUP.test(title) || (held?.isGroup ?? false) });
  }
  return byName;
}

/** Each company whose name is that of exactly one filer. None from a list that did not load. */
export function foreignCandidates(companies: readonly { symbol: string; market: string; name: string }[], list: unknown): ForeignCandidate[] {
  const byName = filersByName(list);
  if (byName.size === 0) return [];
  return companies.flatMap(({ symbol, market, name }) => {
    if (Object.hasOwn(KNOWN, symbol)) return [{ symbol, market, cik: KNOWN[symbol] }];
    const key = plainName(name), found = key ? byName.get(key) : undefined;
    return found?.numbers.size === 1 && (found.isGroup || !GROUP.test(name)) ? [{ symbol, market, cik: [...found.numbers][0] }] : [];
  });
}

/**
 * Whether the filer behind a matching name is that company. Only foreign companies file a 20-F or a
 * 40-F. A 10-K may be an American namesake's (Interparfums Inc and its Paris subsidiary), so that
 * filer must also be at home in the market where the share is listed.
 */
export function isTheSameCompany(submission: unknown, market: string, today: string): boolean {
  const filer = submission as { stateOfIncorporationDescription?: unknown; addresses?: { business?: { stateOrCountryDescription?: unknown } }; filings?: { recent?: { form?: unknown[]; filingDate?: unknown[] } } } | null;
  const recent = filer?.filings?.recent, at = recent?.form?.findIndex((f) => typeof f === "string" && YEARLY.test(f)) ?? -1;
  if (!recent || at < 0 || Date.parse(today) - Date.parse(String(recent.filingDate?.[at])) > RECENT_YEARS * YEAR_MS) return false;
  if (recent.form?.[at] !== "10-K") return true;
  const home = HOME[market] ?? market.replace(/-/g, " ");
  return [filer?.stateOfIncorporationDescription, filer?.addresses?.business?.stateOrCountryDescription].some((place) => typeof place === "string" && place.toLowerCase().includes(home));
}
