// Two NSE disclosures per listed stock, from the exchange's own JSON API:
//
//   corporate-share-holdings-master   each quarter's shareholding-pattern
//                                     filing: promoter and public %, and the
//                                     filing's XBRL.
//   corporates-pit                    insider trades under SEBI's Prohibition
//                                     of Insider Trading rules - who, buy or
//                                     sell, how many, at what value.
//
// Both need NSE_HEADERS (a real browser User-Agent); see _shared/nse.ts.
// Pure: no fetch, no Deno APIs. sync-nse-disclosures does the I/O.

export type ShareholdingFiling = {
  symbol: string;
  quarter_end: string;
  promoter_pct: number | null;
  public_pct: number | null;
  employee_trust_pct: number | null;
  xbrl_url: string | null;
  filed_at: string | null;
  record_id: string;
};

export type InsiderTrade = {
  symbol: string;
  /** NSE's disclosure id - stable, unique per trade line. */
  disclosure_id: string;
  person: string;
  category: string | null;
  transaction: "buy" | "sell" | "pledge" | "revoke" | "other";
  mode: string | null;
  security: string | null;
  quantity: number | null;
  value: number | null;
  holding_after_pct: number | null;
  traded_from: string | null;
  traded_to: string | null;
  disclosed_at: string | null;
  xbrl_url: string | null;
};

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : null);
const num = (v: unknown) => {
  const s = str(v)?.replace(/,/g, "");
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
};

/** "30-JUN-2026" or "13-Feb-2026" -> "2026-06-30". */
export function nseDate(value: unknown): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(str(value) ?? "");
  const month = m ? MONTHS[m[2].toLowerCase()] : undefined;
  return m && month ? `${m[3]}-${month}-${m[1].padStart(2, "0")}` : null;
}

/** "16-JUL-2026 19:24:44" or "18-Feb-2026 19:06" (IST) -> an ISO timestamp. */
export function nseTimestamp(value: unknown): string | null {
  const date = nseDate(value);
  if (!date) return null;
  const time = /\s(\d{2}):(\d{2})(?::(\d{2}))?/.exec(str(value) ?? "");
  const hh = time?.[1] ?? "00", mm = time?.[2] ?? "00", ss = time?.[3] ?? "00";
  const t = Date.parse(`${date}T${hh}:${mm}:${ss}+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

const xbrl = (v: unknown) => {
  const s = str(v);
  // NSE moved its archives to nseindia.in in Nov 2026; filings stopped silently while only .com was allowed.
  return s && /^https:\/\/nsearchives\.nseindia\.(com|in)\//.test(s) ? s : null;
};

/** One row per quarterly shareholding filing, newest first. A revision replaces the original for its quarter. */
export function parseShareholdingMaster(raw: unknown, symbol: string): ShareholdingFiling[] {
  if (!Array.isArray(raw)) return [];
  const byQuarter = new Map<string, ShareholdingFiling>();
  for (const row of raw.filter(isRecord)) {
    const quarter_end = nseDate(row.date);
    const record_id = str(row.recordId);
    if (!quarter_end || !record_id) continue;
    const filing: ShareholdingFiling = {
      symbol,
      quarter_end,
      promoter_pct: num(row.pr_and_prgrp),
      public_pct: num(row.public_val),
      employee_trust_pct: num(row.employeeTrusts),
      xbrl_url: xbrl(row.xbrl),
      filed_at: nseTimestamp(row.broadcastDate) ?? nseTimestamp(row.submissionDate),
      record_id,
    };
    const existing = byQuarter.get(quarter_end);
    if (!existing || (filing.filed_at ?? "") > (existing.filed_at ?? "")) byQuarter.set(quarter_end, filing);
  }
  return [...byQuarter.values()].sort((a, b) => b.quarter_end.localeCompare(a.quarter_end));
}

function transactionOf(type: string | null): InsiderTrade["transaction"] {
  const t = (type ?? "").toLowerCase();
  if (t === "buy") return "buy";
  if (t === "sell") return "sell";
  if (t.includes("revoke") || t.includes("release")) return "revoke";
  if (t.includes("pledge") || t.includes("invoke")) return "pledge";
  return "other";
}

/** Insider trades, newest disclosure first. */
export function parseInsiderTrades(raw: unknown, symbol: string): InsiderTrade[] {
  const rows = isRecord(raw) && Array.isArray(raw.data) ? raw.data : Array.isArray(raw) ? raw : [];
  const trades: InsiderTrade[] = [];
  for (const row of rows.filter(isRecord)) {
    const disclosure_id = str(row.did);
    const person = str(row.acqName);
    if (!disclosure_id || !person) continue;
    if (str(row.symbol) && str(row.symbol) !== symbol) continue;
    trades.push({
      symbol,
      disclosure_id,
      person,
      category: str(row.personCategory),
      transaction: transactionOf(str(row.tdpTransactionType)),
      mode: str(row.acqMode),
      security: str(row.secType),
      quantity: num(row.secAcq),
      value: num(row.secVal),
      holding_after_pct: num(row.afterAcqSharesPer),
      traded_from: nseDate(row.acqfromDt),
      traded_to: nseDate(row.acqtoDt),
      disclosed_at: nseTimestamp(row.date),
      xbrl_url: xbrl(row.xbrl),
    });
  }
  return trades.map(sanedDates).sort((a, b) => (b.disclosed_at ?? "").localeCompare(a.disclosed_at ?? ""));
}

/**
 * A trade cannot happen after it was disclosed. Companies do mistype these
 * (SOLARINDS filed "09-Nov-2026" in September 2026), and a future date sorts the
 * trade to the top of every "latest" list and out of every date window.
 */
function sanedDates(t: InsiderTrade): InsiderTrade {
  const day = t.disclosed_at?.slice(0, 10);
  if (!day) return t;
  const ok = (d: string | null) => (d && d > day ? null : d);
  return { ...t, traded_from: ok(t.traded_from), traded_to: ok(t.traded_to) };
}

/** One filing from corporates-pit-gg, NSE's insider-trading list since May 2026. */
export type PitFiling = { appId: string; xbrlUrl: string; disclosedAt: string | null };

export function parsePitFilings(raw: unknown, symbol: string): PitFiling[] {
  return parsePitWindow(raw).filter((f) => f.symbol === symbol || f.symbol === null).map(({ symbol: _s, ...f }) => f);
}

/**
 * Every company's filings from one corporates-pit-gg call without a symbol
 * (index=equities, optional from_date/to_date): the whole market's insider
 * filings in a date window, one request. The list is not paged - 710 filings
 * for 13 Nov - 12 Dec 2026.
 */
export function parsePitWindow(raw: unknown): (PitFiling & { symbol: string | null })[] {
  const rows = isRecord(raw) && Array.isArray(raw.data) ? raw.data : [];
  return rows.filter(isRecord).flatMap((r) => {
    const appId = str(r.appId);
    const xbrlUrl = xbrl(r.xmlFileName);
    if (!appId || !xbrlUrl) return [];
    return [{ appId, xbrlUrl, symbol: str(r.symbol), disclosedAt: nseTimestamp(r.broadcastDateTime ?? r.exchdisstime) }];
  });
}

/**
 * The trades inside one Regulation 7 filing: NSE stopped putting them in the
 * corporates-pit JSON after April 2026, so they are read from the XBRL, which
 * carries one "DisclosureN" context per trade line.
 */
export function parseInsiderXbrl(xml: string, symbol: string, filing: PitFiling): InsiderTrade[] {
  const byContext = new Map<string, Record<string, string>>();
  const fact = /<[\w-]+:(\w+)\b[^>]*\bcontextRef="(Disclosure\d+)"[^>]*>([^<]*)</g;
  for (const [, name, ctx, value] of xml.matchAll(fact)) {
    const facts = byContext.get(ctx) ?? {};
    facts[name] = value.trim();
    byContext.set(ctx, facts);
  }
  const trades: InsiderTrade[] = [];
  for (const [ctx, f] of byContext) {
    const person = str(f.NameOfThePerson);
    if (!person) continue;
    const iso = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    trades.push(sanedDates({
      symbol,
      disclosure_id: `gg:${filing.appId}:${ctx}`,
      person,
      category: str(f.CategoryOfPerson),
      transaction: transactionOf(str(f.SecuritiesAcquiredOrDisposedTransactionType)),
      mode: str(f.ModeOfAcquisitionOrDisposal),
      security: str(f.TypeOfInstrument),
      quantity: num(f.SecuritiesAcquiredOrDisposedNumberOfSecurity),
      value: num(f.SecuritiesAcquiredOrDisposedValueOfSecurity),
      holding_after_pct: num(f.SecuritiesHeldPostAcquistionOrDisposalPercentageOfShareholding),
      traded_from: iso(f.DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyFromDate),
      traded_to: iso(f.DateOfAllotmentAdviceOrAcquisitionOfSharesOrSaleOfSharesSpecifyToDate),
      disclosed_at: filing.disclosedAt,
      xbrl_url: filing.xbrlUrl,
    }));
  }
  return trades;
}

/**
 * The promoter group's holding and pledge from a shareholding-pattern XBRL
 * (the "ShareholdingOfPromoterAndPromoterGroup" total). Null when the filing
 * has no promoter total, as for a company with no promoter.
 */
export function parseShpPledge(xml: string): { promoter_shares: number; promoter_pledged_shares: number; promoter_pledged_pct: number } | null {
  const fact = (name: string) => {
    const m = new RegExp(`<[\\w-]+:${name}\\b[^>]*contextRef="ShareholdingOfPromoterAndPromoterGroup_ContextI"[^>]*>([^<]*)<`).exec(xml);
    return m ? num(m[1]) : null;
  };
  const held = fact("NumberOfShares");
  if (!held) return null;
  const pledged = fact("NumberOfSharesEncumberedUnderPledged") ?? 0;
  return { promoter_shares: held, promoter_pledged_shares: pledged, promoter_pledged_pct: (pledged / held) * 100 };
}

export type HolderGroup = { key: string; pct: number; holders: number };
export type NamedHolder = { name: string; group: string; pct: number };
export type ForeignLimit = { date: string; held_pct: number; limit_pct: number };
export type ShareholdingDetail = {
  shares: number | null;
  holders: number;
  public_holders: number | null;
  public_pct: number | null;
  /** Null when the groups do not add up to the public total. */
  groups: HolderGroup[] | null;
  named: NamedHolder[];
  /** Newest first: the report date and the four quarter ends before it. */
  foreign: ForeignLimit[];
};

/** The finest groups of the public shareholding, so that together they are the public total. */
const PUBLIC_GROUPS = [
  "MutualFundsOrUTI", "VentureCapitalFunds", "AlternativeInvestmentFunds", "Banks", "InsuranceCompanies",
  "ProvidentFundsOrPensionFunds", "AssetReconstructionCompanies", "SovereignWealthFundsDomestic", "NBFCsRegisteredWithRBI",
  "OtherFinancialInstitutions", "OtherInstitutionsDomestic",
  "ForeignDirectInvestment", "ForeignVentureCapitalInvestors", "SovereignWealthFundsForeign",
  "InstitutionsForeignPortfolioInvestorCategoryOne", "InstitutionsForeignPortfolioInvestorCategoryTwo",
  "OverseasDepositories", "OtherInstitutionsForeign",
  "Governments",
  "AssociateCompaniesOrSubsidiaries", "DirectorsAndDirectorsRelatives", "KeyManagerialPersonnel",
  "RelativesOfPromotersOtherThanPromoterGroup", "InvestorEducationAndProtectionFund",
  "ResidentIndividualShareholdersHoldingNominalShareCapitalUpToRsTwoLakh",
  "ResidentIndividualShareholdersHoldingNominalShareCapitalInExcessOfRsTwoLakh",
  "NonResidentIndians", "ForeignNationals", "ForeignCompanies", "BodiesCorporate", "OtherNonInstitutions",
];
/** How far, in percentage points, the groups may be from the public total. */
const SPLIT_TOLERANCE = 0.1;
/** Holders may be named only from these groups: institutions, and companies. */
const NAMEABLE = new Set([
  "MutualFundsOrUTI", "VentureCapitalFunds", "AlternativeInvestmentFunds", "Banks", "InsuranceCompanies",
  "ProvidentFundsOrPensionFunds", "AssetReconstructionCompanies", "SovereignWealthFundsDomestic", "NBFCsRegisteredWithRBI",
  "OtherFinancialInstitutions", "OtherInstitutionsDomestic", "ForeignDirectInvestment", "ForeignVentureCapitalInvestors",
  "SovereignWealthFundsForeign", "InstitutionsForeignPortfolioInvestorCategoryOne",
  "InstitutionsForeignPortfolioInvestorCategoryTwo", "OtherInstitutionsForeign", "BodiesCorporate", "ForeignCompanies",
]);
/** Where any holder that is not a person lands: only a plain company name is let through. */
const COMPANY_GROUPS = new Set(["BodiesCorporate", "ForeignCompanies"]);
/** A person can be filed in any group, so a name must also say it is an organisation. */
const ORGANISATION = /\b(funds?|limited|ltd|llp|llc|inc|plc|pte|corporation|corp|company|co|bank|insurance|assurance|government|authority|trust|trustees?|pension|etf|scheme|investments?|capital|holdings?|mutual|society|board|undertaking|portfolio|series|bv|gmbh|sicav|ucits|icav|index|partners|management|lic)\b/i;
const PERSONAL = /\b(huf|family|karta|estate of)\b|^(mr|mrs|ms|miss|shri|smt|dr)\b/i;
const COMPANY = /\b(limited|ltd|llp|llc|inc|plc|pte|corporation|company|bv|gmbh)\b/i;

/** Only these elements are ever read out of a filing; it also holds PANs, which are not. */
const DETAIL_FACT = /<[\w-]+:(NumberOfShareholders|NumberOfShares|ShareholdingAsAPercentageOfTotalNumberOfShares|NameOfTheShareholder|WhetherACategoryOrMoreThan1PercentageOfShareholding|PercentageOfLimitsUtilized|PercentageOfBoardApprovedLimits)\b[^>]*?contextRef="([^"]+)"[^>]*>([^<]*)</g;

type Facts = Map<string, Record<string, string>>;

function detailFacts(xml: string): Facts {
  const facts: Facts = new Map();
  for (const [, name, ctx, value] of xml.matchAll(DETAIL_FACT)) {
    facts.set(ctx, { ...facts.get(ctx), [name]: value.trim() });
  }
  return facts;
}

/** A filed fraction (0.1031) as a percentage (10.31). */
const percent = (v: string | undefined) => {
  const n = num(v);
  return n === null ? null : Math.round(n * 1e6) / 1e4;
};

function splitOf(facts: Facts, publicPct: number | null): HolderGroup[] | null {
  const groups = PUBLIC_GROUPS.flatMap((key) => {
    const f = facts.get(`${key}_ContextI`);
    const pct = percent(f?.ShareholdingAsAPercentageOfTotalNumberOfShares);
    return pct === null ? [] : [{ key, pct, holders: num(f?.NumberOfShareholders) ?? 0 }];
  });
  const sum = groups.reduce((a, g) => a + g.pct, 0);
  if (publicPct === null || groups.length === 0 || Math.abs(sum - publicPct) > SPLIT_TOLERANCE + 1e-9) return null;
  return groups;
}

/** "DetailsOfSharesHeldByInstitutionsForeignPortfolioInvestorOne" and "MutualFundsOrUTI" to the group's total name. */
const groupOfDetail = (name: string) =>
  name.replace(/^DetailsOfSharesHeldBy/, "").replace(/PortfolioInvestor(One|Two)$/, "PortfolioInvestorCategory$1");

const unescapeXml = (s: string) => s.replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

function mayName(name: string, group: string): boolean {
  if (!NAMEABLE.has(group) || PERSONAL.test(name)) return false;
  return COMPANY_GROUPS.has(group) ? COMPANY.test(name) && !/\btrust/i.test(name) : ORGANISATION.test(name);
}

function namedOf(facts: Facts): NamedHolder[] {
  const out: NamedHolder[] = [];
  for (const [ctx, f] of facts) {
    const m = /^D_(.+?)_Context_?(\d+)$/.exec(ctx);
    if (!m || !f.NameOfTheShareholder || f.WhetherACategoryOrMoreThan1PercentageOfShareholding === "Category") continue;
    const name = unescapeXml(f.NameOfTheShareholder);
    const group = groupOfDetail(m[1]);
    const pct = percent(facts.get(`${m[1]}_Context${m[2]}`)?.ShareholdingAsAPercentageOfTotalNumberOfShares);
    if (pct !== null && pct >= 1 && mayName(name, group)) out.push({ name, group, pct });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

/** Each filed value of the foreign limit, dated by its own context (MainI, MainPYI, ...). */
function foreignOf(xml: string, facts: Facts): ForeignLimit[] {
  const contexts = xml.matchAll(/<(?:xbrli:)?context id="(MainP*Y?I)">[\s\S]*?<(?:xbrli:)?instant>(\d{4}-\d{2}-\d{2})</g);
  const out: ForeignLimit[] = [];
  for (const [, id, date] of contexts) {
    const held_pct = percent(facts.get(id)?.PercentageOfLimitsUtilized);
    const limit_pct = percent(facts.get(id)?.PercentageOfBoardApprovedLimits);
    // Zero is how a company with nothing to report files it; over 100 is a mistyped unit.
    if (held_pct !== null && held_pct <= 100 && limit_pct !== null && limit_pct > 0 && limit_pct <= 100) out.push({ date, held_pct, limit_pct });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** A refusal page can arrive as a normal answer; read as a filing, it would wipe the figures held. */
export const isXbrl = (text: string): boolean => /<(?:[\w-]+:)?xbrl[\s>]/.test(text);

/** Who owns the company, from the same filing as the pledge. Null when it has no shareholding total. */
export function parseShpDetail(xml: string): ShareholdingDetail | null {
  const facts = detailFacts(xml);
  const all = facts.get("ShareholdingPattern_ContextI");
  const holders = num(all?.NumberOfShareholders);
  if (holders === null) return null;
  const pub = facts.get("PublicShareholding_ContextI");
  const public_pct = percent(pub?.ShareholdingAsAPercentageOfTotalNumberOfShares);
  return {
    shares: num(all?.NumberOfShares),
    holders,
    public_holders: num(pub?.NumberOfShareholders),
    public_pct,
    groups: splitOf(facts, public_pct),
    named: namedOf(facts),
    foreign: foreignOf(xml, facts),
  };
}
