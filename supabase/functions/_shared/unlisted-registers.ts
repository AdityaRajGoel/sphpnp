/**
 * What the public registers say about an unlisted company. Pure: no fetch, no Deno APIs.
 *
 *  - Corporate identification number (CIN): state, year and kind are written in it. So is an
 *    industry code, but companies formed around the 2008 change of code list carry either list's
 *    (Flipkart's would read as air transport), so it is left out.
 *  - Global LEI Index (GLEIF, CC0): legal name, registered office, parent company.
 *  - Ministry of Corporate Affairs company master data (data.gov.in, Government Open Data
 *    License - India, credit required): capital, status, category.
 */
import { companyKey } from "./unlisted-sources.ts";

export interface LeiRecord {
  lei: string;
  name: string;
  cin: string | null;
  address: string | null;
  registered: string | null;
  status: string | null;
  direct_parent: { name: string; country: string | null } | null;
  ultimate_parent: { name: string; country: string | null } | null;
}
export interface McaRecord {
  cin: string;
  name: string;
  status: string | null;
  company_class: string | null;
  category: string | null;
  registered: string | null;
  authorised_capital: number | null;
  paid_up_capital: number | null;
  roc: string | null;
  address: string | null;
  activity: string | null;
}
export interface CinFacts { state: string | null; year: number; kind: string | null }

export const CIN = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
export const validCin = (value: unknown): string | null => {
  const cin = typeof value === "string" ? value.trim().toUpperCase() : "";
  return CIN.test(cin) ? cin : null;
};

const STATES: Record<string, string> = {
  AN: "Andaman and Nicobar Islands", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CH: "Chandigarh", CT: "Chhattisgarh",
  CG: "Chhattisgarh", DD: "Daman and Diu", DL: "Delhi", DN: "Dadra and Nagar Haveli", GA: "Goa", GJ: "Gujarat", HP: "Himachal Pradesh", HR: "Haryana",
  JH: "Jharkhand", JK: "Jammu and Kashmir", KA: "Karnataka", KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MH: "Maharashtra", ML: "Meghalaya",
  MN: "Manipur", MP: "Madhya Pradesh", MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", OR: "Odisha", PB: "Punjab", PY: "Puducherry", RJ: "Rajasthan",
  SK: "Sikkim", TG: "Telangana", TN: "Tamil Nadu", TR: "Tripura", TS: "Telangana", TZ: "Tamil Nadu", UP: "Uttar Pradesh", UR: "Uttarakhand",
  UT: "Uttarakhand", UK: "Uttarakhand", WB: "West Bengal",
};
const KINDS: Record<string, string> = {
  PLC: "Public limited company", PTC: "Private limited company", FLC: "Public company, subsidiary of a foreign company",
  FTC: "Private company, subsidiary of a foreign company", GOI: "Union government company", SGC: "State government company",
  NPL: "Not-for-profit company", ULL: "Unlimited public company", ULT: "Unlimited private company", GAP: "Company limited by guarantee",
  GAT: "Private company limited by guarantee", OPC: "One person company",
};
/** What a CIN says by itself: L17110MH1973PLC019786 is a Maharashtra public company formed in 1973. */
export function cinFacts(value: unknown): CinFacts | null {
  const cin = validCin(value);
  if (!cin) return null;
  return { state: STATES[cin.slice(6, 8)] ?? null, year: Number(cin.slice(8, 12)), kind: KINDS[cin.slice(12, 15)] ?? null };
}

const str = (value: unknown): string | null => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text && !/^(?:na|n\/a|null|-+)$/i.test(text) ? text : null;
};
const day = (value: unknown): string | null => (typeof value === "string" ? /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] ?? null : null);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? value as Record<string, unknown> : {});

/** India's registry dates sit at midnight IST, which GLEIF writes as 18:30 UTC the day before. */
function indianDay(value: unknown): string | null {
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? null : new Date(time + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

function address(value: unknown): string | null {
  const a = record(value);
  const lines = Array.isArray(a.addressLines) ? a.addressLines.map(str) : [];
  return [...lines, str(a.city), str(a.postalCode)].filter(Boolean).join(", ") || null;
}

export const parentOf = (payload: unknown): LeiRecord["direct_parent"] => {
  const entity = record(record(record(record(payload).data).attributes).entity);
  const name = str(record(entity.legalName).name);
  return name ? { name, country: str(record(entity.legalAddress).country) } : null;
};

export interface LeiMatch { record: LeiRecord; links: { direct: string | null; ultimate: string | null } }

/** GLEIF hosts the links it returns; anything else is refused. */
const gleifLink = (value: unknown): string | null =>
  typeof value === "string" && value.startsWith("https://api.gleif.org/api/v1/lei-records/") ? value : null;

/**
 * The company's own record in a search result: the CIN when we have one, else the exact legal
 * name bar "Limited" and the like. Provident funds and trusts of the same name are not it.
 */
export function pickLei(payload: unknown, want: { cin: string | null; slug: string; names: readonly string[] }): LeiMatch | null {
  const list = record(payload).data;
  if (!Array.isArray(list)) return null;
  const keys = new Set([want.slug, ...want.names.map(companyKey)]);
  for (const item of list.map(record)) {
    const entity = record(record(item.attributes).entity);
    const name = str(record(entity.legalName).name);
    const cin = validCin(entity.registeredAs);
    const address_ = record(entity.legalAddress);
    if (!name || typeof item.id !== "string" || !/^[A-Z0-9]{20}$/.test(item.id) || entity.category !== "GENERAL" || address_.country !== "IN") continue;
    if (want.cin ? cin !== want.cin : !keys.has(companyKey(name))) continue;
    const links = record(item.relationships);
    const link = (kind: string) => gleifLink(record(record(links[kind]).links)["lei-record"]);
    return {
      record: {
        lei: item.id, name, cin, address: address(address_), registered: indianDay(entity.creationDate), status: str(entity.status),
        direct_parent: null, ultimate_parent: null,
      },
      links: { direct: link("direct-parent"), ultimate: link("ultimate-parent") },
    };
  }
  return null;
}

const amount = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/,/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** One company from the Ministry's master data, or null when the answer is about another CIN. */
export function parseMca(payload: unknown, cin: string): McaRecord | null {
  const rows = record(payload).records;
  const row = (Array.isArray(rows) ? rows : []).map(record).find((r) => validCin(r.CIN) === cin);
  const name = str(row?.CompanyName);
  if (!row || !name) return null;
  return {
    cin, name,
    status: str(row.CompanyStatus),
    company_class: str(row.CompanyClass),
    category: str(row.CompanyCategory),
    registered: day(row.CompanyRegistrationdate_date),
    authorised_capital: amount(row.AuthorizedCapital),
    paid_up_capital: amount(row.PaidupCapital),
    roc: str(row.CompanyROCcode),
    address: str(row.Registered_Office_Address),
    activity: str(row.CompanyIndustrialClassification),
  };
}
