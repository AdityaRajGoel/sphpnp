// A company's profile from BSE's own API: CorpInfoNew (directors, contacts, registrar, CIN,
// auditors) and ComHeadernew (BSE's four-level industry classification). Facts only,
// as BSE publishes them; nothing here writes prose about the company.
//
// Pure: no fetch. scripts/host-company-profile.mts fetches (BSE answers Node, not Deno) and
// sync-company-profile parses and writes with these functions.

export type Auditor = { name: string; registration_no: string | null };
export type Director = { position: number; name: string; designation: string };
export type CompanyProfile = {
  symbol: string;
  bse_code: string;
  isin: string | null;
  website_url: string | null;
  registered_address: string | null;
  ir_email: string | null;
  registrar_name: string | null;
  registrar_email: string | null;
  registrar_website: string | null;
  cin: string | null;
  listing_date: string | null;
  market_lot: number | null;
  auditors: Auditor[];
  secretarial_auditor: string | null;
  sector: string | null;
  industry: string | null;
  industry_group: string | null;
  sub_industry: string | null;
};
export type ParsedProfile = { profile: CompanyProfile; directors: Director[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const first = (v: unknown): Record<string, unknown> => (Array.isArray(v) && isRecord(v[0]) ? v[0] : {});
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : []);
const text = (v: unknown): string | null => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = String(v).replace(/\s+/g, " ").trim().replace(/[,;]+$/, "").trim();
  return s ? s : null;
};

/**
 * A company-supplied web address as a safe https/http URL, or null. BSE's field is free text
 * entered by the company ("www.ril.com", sometimes with a scheme, sometimes junk), and it
 * becomes an outbound link, so only a plain http(s) host with a dot and no credentials passes.
 */
export function normalizeWebUrl(raw: unknown): string | null {
  const s = text(raw);
  if (!s || /\s/.test(s)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s.replace(/^\/\//, "")}`;
  let url: URL;
  try { url = new URL(withScheme); } catch { return null; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(url.hostname)) return null;
  return url.href;
}

const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
/** The first valid address of a field that may list several ("a@x.com, b@x.com"). */
export function firstEmail(raw: unknown): string | null {
  const s = text(raw);
  if (!s) return null;
  return s.split(/[,;\s]+/).find((p) => EMAIL.test(p))?.toLowerCase() ?? null;
}

function address(t1: Record<string, unknown>): string | null {
  const pin = typeof t1.nPIN === "number" && t1.nPIN > 0 ? String(t1.nPIN) : text(t1.nPIN);
  const parts = [text(t1.Address), text(t1.City), text(t1.State), pin].filter((p): p is string => p !== null);
  return parts.length > 0 ? parts.join(", ") : null;
}

function listingDate(v: unknown): string | null {
  const m = typeof v === "string" ? /^(\d{4}-\d{2}-\d{2})T/.exec(v) : null;
  return m ? m[1] : null;
}

/** "Mr. K V Kamath" is stored without the honorific: it is a title, not part of the name. */
export function directorName(r: Record<string, unknown>): string | null {
  return text([r.sFirstname, r.sMiddlename, r.sLastname].map(text).filter(Boolean).join(" "));
}

/**
 * The profile and board for one stock, or null when BSE answered with neither (an unknown
 * scrip returns empty tables, which must not overwrite a good profile with blanks).
 */
export function parseCompanyProfile(corp: unknown, header: unknown, symbol: string, bseCode: string): ParsedProfile | null {
  if (!isRecord(corp)) return null;
  const t1 = first(corp.Table1);
  const reg = first(corp.Table2);
  const t3 = first(corp.Table3);
  const people = rows(corp.Table);
  if (people.length === 0 && Object.keys(t1).length === 0 && Object.keys(t3).length === 0) return null;
  const h = isRecord(header) ? header : {};

  const directors: Director[] = [];
  for (const r of people) {
    const name = directorName(r);
    const designation = text(r.sDesignation);
    if (name && designation) directors.push({ position: directors.length + 1, name, designation });
  }
  const auditors = rows(corp.TableST).flatMap((r) => {
    const name = text(r.NameOfFirm);
    return name ? [{ name, registration_no: text(r.RegistrationNo) }] : [];
  });
  const lot = Number(t3.MARKET_LOT);

  return {
    profile: {
      symbol, bse_code: bseCode,
      isin: text(t3.ISIN_NUMBER) ?? text(h.ISIN),
      website_url: normalizeWebUrl(t1.sURL),
      registered_address: address(t1),
      ir_email: firstEmail(t1.sEmail),
      registrar_name: text(reg.RegName),
      registrar_email: firstEmail(reg.fld_Emailid),
      registrar_website: normalizeWebUrl(reg.WebSite),
      cin: text(t3.fld_cin),
      listing_date: listingDate(t3.lISTING_DATE),
      market_lot: Number.isInteger(lot) && lot > 0 ? lot : null,
      auditors,
      secretarial_auditor: text(first(corp.TableSC).Name_of_Secretarial_Audit_Firm),
      sector: text(h.Sector),
      industry: text(h.IndustryNew),
      industry_group: text(h.IGroup),
      sub_industry: text(h.ISubGroup) ?? text(t3.Industry),
    },
    directors,
  };
}

/** A stable fingerprint of what a refresh would store, so an unchanged profile is skipped. */
export async function profileHash(p: ParsedProfile): Promise<string> {
  const data = new TextEncoder().encode(JSON.stringify([p.profile, p.directors]));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type DirectorKind = "executive" | "independent" | "non-executive" | "director" | "officer";

/**
 * The board role BSE's designation text states. "officer" covers CFO, company secretary and the
 * like; "director" is a director whose text says neither executive nor independent.
 */
export function directorKind(designation: string): DirectorKind {
  const d = designation.toLowerCase();
  if (/independent/.test(d) && !/non[\s-]*independent/.test(d)) return "independent";
  if (/non[\s-]*executive/.test(d)) return "non-executive";
  if (!/director|chairperson|chairman/.test(d)) return "officer";
  return /executive|managing director|whole[\s-]*time/.test(d) ? "executive" : "director";
}
