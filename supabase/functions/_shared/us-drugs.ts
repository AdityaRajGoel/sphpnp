// US drug approvals and recalls of Indian listed companies, from openFDA (public domain, CC0; no key).
// Pure: sync-us-drugs does the I/O.

/**
 * The names a company and its subsidiaries file under with the US regulator, by how each name starts. Kept by
 * hand: a shared word is not enough ("Cadila Pharmaceuticals" is no part of Zydus, once Cadila Healthcare, and
 * "Bell Pharmaceuticals" of Minnesota none of Marksans, which owns Bell, Sons & Co). On 31 Dec 2026 each
 * subsidiary here was named in its parent's own related-party filing (stock_filing_facts).
 */
export const US_DRUG_NAMES: Readonly<Record<string, readonly string[]>> = {
  AJANTPHARM: ["AJANTA"], ALKEM: ["ALKEM", "ASCEND LAB"], APLLTD: ["ALEMBIC"], AUROPHARMA: ["AUROBINDO", "AUROLIFE", "AUROMEDICS", "EUGIA"],
  BIOCON: ["BIOCON"], CAPLIPOINT: ["CAPLIN"], CIPLA: ["CIPLA", "INVAGEN", "EXELAN"], COHANCE: ["COHANCE"], CONCORDBIO: ["CONCORD BIOTECH"],
  DRREDDY: ["DR REDDY"], EMCURE: ["EMCURE"], FDC: ["FDC LTD", "FDC LIMITED"], GLAND: ["GLAND"], GLENMARK: ["GLENMARK"], GRANULES: ["GRANULES"],
  INDOCO: ["INDOCO"], IPCALAB: ["IPCA"], JUBLPHARMA: ["JUBILANT"], LAURUSLABS: ["LAURUS"], LUPIN: ["LUPIN", "NOVEL LAB"],
  MANKIND: ["MANKIND PHARMA"], MARKSANS: ["MARKSANS", "TIME CAP LAB"], NATCOPHARM: ["NATCO"], ONESOURCE: ["ONESOURCE"], ORCHPHARMA: ["ORCHID"],
  PPLPHARMA: ["PIRAMAL"], RUBICON: ["RUBICON"], SENORES: ["SENORES", "HAVIX"], SHILPAMED: ["SHILPA"], STAR: ["STRIDES"],
  SUNPHARMA: ["SUN PHARM", "TARO", "OHM LAB", "RANBAXY", "CARACO"], TORNTPHARM: ["TORRENT"], UNICHEMLAB: ["UNICHEM"],
  WOCKPHARMA: ["WOCKHARDT"], ZYDUSLIFE: ["ZYDUS", "SENTYNL", "VIONA"],
};

export type UsDrugRecord = {
  kind: "approval" | "recall";
  /** Application number, or recall number. */
  ref: string;
  symbol: string;
  day: string;
  product: string;
  /** Form and strengths approved, or why it was recalled. */
  detail: string | null;
  /** The name it is filed under. */
  firm: string;
  /** "ANDA" (a generic), "NDA", "BLA"; or "Class I" to "Class III". */
  class: string;
  /** Products recalled together share one. */
  event: string | null;
  open: boolean;
};

const plain = (name: string): string => name.toUpperCase().replace(/['’]/g, "").replace(/[^A-Z\d]+/g, " ").trim();
const isOurs = (symbol: string, name: string): boolean => (US_DRUG_NAMES[symbol] ?? []).some((start) => plain(name).startsWith(start));

const API = "https://api.fda.gov/drug";
/** The most one answer may hold; `readAll` in the function refuses an answer that says there are more. */
export const PAGE = 1000;
const compact = (iso: string): string => iso.replace(/-/g, "");
const search = (path: string, terms: string): string => `${API}/${path}.json?search=${encodeURIComponent(terms)}&limit=${PAGE}`;

/** Applications with any decision between the two days: the approval itself is picked out of each. */
export function approvalsUrl(symbol: string, from: string, to: string): string {
  const names = US_DRUG_NAMES[symbol].map((n) => `sponsor_name:${n.replace(/ /g, "*")}*`).join(" OR ");
  return search("drugsfda", `(${names}) AND submissions.submission_status_date:[${compact(from)} TO ${compact(to)}]`);
}

export function recallsUrl(symbol: string, from: string, to: string): string {
  const names = US_DRUG_NAMES[symbol].map((n) => `(${n.split(" ").map((word) => `recalling_firm:${word.toLowerCase()}*`).join(" AND ")})`).join(" OR ");
  return search("enforcement", `(${names}) AND recall_initiation_date:[${compact(from)} TO ${compact(to)}]`);
}

type Row = Record<string, unknown>;
const rowsIn = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => typeof x === "object" && x !== null) : []);
const text = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const day = (v: unknown): string | null => { const m = /^(\d{4})(\d{2})(\d{2})$/.exec(text(v)); return m ? `${m[1]}-${m[2]}-${m[3]}` : null; };
const sentence = (s: string): string => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()).replace(/ (And|In|With|For|Of) /g, (w) => w.toLowerCase());
/** "EQ 15MG BASE" (as much as 15 mg of the pure medicine) is "15 mg"; the same dose given again in brackets goes. */
const strength = (s: string): string => s.replace(/\s*\(EQ [^)]*\)/g, "").replace(/\bEQ (?=[\d.])/g, "").replace(/ (?:BASE|ACID)\b/g, "").replace(/([\d.])(MG|MCG|GM|ML)\b/g, (_, n: string, unit: string) => `${n} ${unit === "GM" ? "g" : unit.toLowerCase()}`).replace(/\/ML\b/g, "/ml");
const cut = (s: string, most: number): string => (s.length <= most ? s : `${s.slice(0, most).replace(/[\s,;(]+\S*$/, "")}…`);

/** A drug is on the list once, on the day its application was first approved. */
export function parseApprovals(results: unknown, symbol: string, from: string): UsDrugRecord[] {
  return rowsIn(results).flatMap((r): UsDrugRecord[] => {
    const firm = text(r.sponsor_name), ref = text(r.application_number);
    const first = rowsIn(r.submissions).find((s) => s.submission_type === "ORIG" && s.submission_status === "AP");
    const approved = day(first?.submission_status_date);
    const products = rowsIn(r.products);
    const name = text(products[0]?.brand_name);
    if (!isOurs(symbol, firm) || !ref || !approved || approved < from || !name) return [];
    const forms = [...new Set(products.map((p) => text(p.dosage_form).toLowerCase()).filter(Boolean))];
    const strengths = [...new Set(products.map((p) => rowsIn(p.active_ingredients).map((i) => strength(text(i.strength))).filter(Boolean).join(" + ")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    const detail = [forms.join(", "), strengths.join("; ")].filter(Boolean).join(": ");
    return [{ kind: "approval", ref, symbol, day: approved, product: sentence(name), detail: detail ? cut(detail, 160) : null, firm, class: /^[A-Z]+/.exec(ref)?.[0] ?? "", event: null, open: false }];
  });
}

/** "D-0202-2027". A recall not yet classified carries "N/A". */
const RECALL_NUMBER = /^[A-Z]-\d+-\d{4}$/;

/** "Metformin Hydrochloride Tablets, USP, 500 mg, 100-count bottles, Rx only, Manufactured by: …" up to the packing. */
const productOf = (description: string): string => cut(description.split(/,?\s*(?:\ba\.?\)|\bRx\b|NDC\b|Manufactured\b|Mfg\b|Made in\b|Distributed\b|packaged\b)/i)[0].replace(/[\s,;:(]+$/, "") || description, 140);

export function parseRecalls(results: unknown, symbol: string, from: string): UsDrugRecord[] {
  const recalls = rowsIn(results).flatMap((r): UsDrugRecord[] => {
    const firm = text(r.recalling_firm), number = text(r.recall_number), begun = day(r.recall_initiation_date), what = text(r.product_description);
    if (!isOurs(symbol, firm) || !begun || begun < from || !what) return [];
    const product = productOf(what);
    const ref = RECALL_NUMBER.test(number) ? number : `${text(r.event_id)}:${product}`;
    return [{ kind: "recall", ref, symbol, day: begun, product, detail: cut(text(r.reason_for_recall), 260) || null, firm, class: text(r.classification), event: text(r.event_id) || null, open: text(r.status) === "Ongoing" }];
  });
  // Two sizes of one unnumbered product read the same once the packing is cut off.
  return [...new Map(recalls.map((r) => [r.ref, r])).values()];
}
