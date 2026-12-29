/**
 * What an Ask AI question is about: the companies, funds, indices, commodities, IPOs and bonds it
 * names (from site_index), the figures the site stores on each, and the pages that hold more.
 * Links come from this lookup, never from the model. Every read is optional: one that fails drops out.
 */
import { paysOut } from "./etf-text.ts";
import { eventLine, fetchCompanyRecord, formatCompanyRecord, type RecordEvent } from "./company-record.ts";
import { plainCompany, type Seat } from "./directors.ts";
import type { ChatTurn, SiteLink } from "./chat-assist.ts";
import { fundBaseName, isCurrent, plansOf, usualNavDate, type PlanRow } from "./mf-funds.ts";
import { SCHEME_A_CLOSED, npsFunds, type NpsRow } from "./nps-text.ts";
import { pickMatches, questionTerms, type SiteMatch } from "./site-index.ts";
import { pagesForQuestion } from "./site-pages.ts";

// deno-lint-ignore no-explicit-any
type Sb = any;
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const QUERY_MS = 4_000;
const MAX_NAMED = 4;
const MAX_LINKS = 4;
/** With more companies than this in one question, their filings and holdings are left out: they would crowd out the figures. */
const MAX_WITH_RECORD = 2;
const MATCH_COLUMNS = "kind,code,name,detail,path,size";
/** Pages of one thing, other than a stock's own (that one is read by assistant-context.ts). */
const ITEM_PAGE = /^\/(?:mutual-funds|etfs|reits|nps|directors|ipo|unlisted-space|global-markets\/[^/]+)\/[^/]+$/;

export async function readRows<T = Row>(query: PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  try {
    const slow = new Promise<{ data: null }>((resolve) => setTimeout(() => resolve({ data: null }), QUERY_MS));
    return (await Promise.race([query, slow])).data ?? [];
  } catch {
    return [];
  }
}

// ---- writing figures down ---------------------------------------------------

const has = (v: unknown): boolean => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const num = (v: unknown, digits = 2): string => (has(v) ? Number(v).toLocaleString("en-IN", { maximumFractionDigits: digits }) : "N/A");
const pct = (v: unknown): string => (has(v) ? `${Number(v) > 0 ? "+" : ""}${num(v)}%` : "N/A");
/** "price ₹5" for each figure we hold; one we do not hold is left out, so the model is not tempted to fill it. */
const line = (head: string, parts: [string, unknown, string][]): string =>
  `${head}: ${parts.filter(([, value]) => has(value)).map(([label, , text]) => `${label} ${text}`).join(", ") || "no figures stored"}`;
const rupees = (v: unknown): string => `₹${num(v)}`;
const crore = (v: unknown): string => `₹${num(v, 0)} crore`;

export function stockFact(name: string, r: Row | undefined): string {
  if (!r) return `${name}: listed on NSE, no figures stored`;
  return line(`${name} (NSE: ${r.symbol}, as of ${r.trade_date})`, [
    ["close", r.close, rupees(r.close)], ["change on the day", r.change_pct, pct(r.change_pct)],
    ["52-week low", r.low_52, rupees(r.low_52)], ["52-week high", r.high_52, rupees(r.high_52)],
    ["P/E", r.pe, num(r.pe)], ["market cap", r.market_cap_cr, crore(r.market_cap_cr)], ["delivery", r.deliv_per, `${num(r.deliv_per)}% of volume`],
  ]);
}

const median = (values: number[]): number | null => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length === 0 ? null : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
type FundRow = PlanRow & { slug: string; scheme_name: string; amc: string | null; fund_category: string; fund_group: string };
const YEARS = [["ret_1y", "1 year"], ["ret_3y", "3 years a year"], ["ret_5y", "5 years a year"]] as const;

/** The median return of the direct plans of a category, one plan a fund, as the fund pages work it out. */
export function categoryFact(category: string, rows: readonly FundRow[]): string {
  const usual = usualNavDate(rows);
  const current = usual ? rows.filter((r) => r.plan === "direct" && isCurrent(r, usual)) : [];
  const funds = [...new Set(current.map((r) => r.slug))].map((slug) => plansOf(current.filter((r) => r.slug === slug)).direct!);
  const parts = YEARS.map(([key, label]): [string, unknown, string] => {
    const value = median(funds.map((f) => f[key]).filter(has).map(Number));
    return [label, value, pct(value)];
  });
  return line(`${/(funds|ETFs)$/i.test(category) ? category : `${category} funds`}, median return of ${funds.length} direct plans`, parts);
}

export function fundFact(rows: readonly FundRow[]): string {
  const { direct, regular } = plansOf(rows);
  return [direct, regular].flatMap((r) => (r ? [line(`${fundBaseName(r.scheme_name)}, ${r.plan} plan (${r.fund_category}, NAV of ${r.nav_date})`,
    [["NAV", r.nav, `₹${num(r.nav, 4)}`], ...YEARS.map(([key, label]): [string, unknown, string] => [`return over ${label}`, r[key], pct(r[key])])])] : [])).join("\n");
}

const usd = (v: number): string => (v >= 1e12 ? `$${num(v / 1e12)} trillion` : `$${num(v / 1e9)} billion`);
export function foreignFact(r: Row): string {
  return line(`${r.name} (${r.symbol}, ${r.market}, as of ${r.as_of})`, [
    ["price", r.price, `${num(r.price)} ${r.currency}`], ["in rupees", r.price_inr, rupees(r.price_inr)], ["change on the day", r.day, pct(r.day)], ["change in a year", r.year, pct(r.year)],
    ["market value", r.cap_usd, usd(Number(r.cap_usd))], ["P/E", r.pe, num(r.pe)], ["P/B", r.pb, num(r.pb)], ["dividend yield", r.dividend_yield, `${num(r.dividend_yield)}%`],
    ["return on equity", r.roe, `${num(r.roe)}%`], ["revenue growth", r.revenue_growth, pct(r.revenue_growth)],
  ]);
}

/** An index, commodity, currency, coin or bond abroad, from the row sync-world keeps. A yield moves in points, not per cent. */
export function marketFact(r: Row | null | undefined): string | null {
  if (!r || !has(r.last)) return null;
  const isYield = r.kind === "yield";
  const unit = isYield ? "%" : r.kind === "index" ? "" : r.kind === "rate" ? " rupees for one" : ` ${r.currency ?? ""}${r.unit ? ` per ${r.unit}` : ""}`;
  const move = (v: unknown) => (isYield ? `${num(v)} percentage points` : pct(v));
  return line(`${r.name} (as of ${r.as_of})`, [
    [isYield ? "yield" : "last", r.last, `${num(r.last)}${unit}`], ["change on the day", r.day, move(r.day)], ["in a month", r.month, move(r.month)], ["in a year", r.year, move(r.year)],
    ["in a year in rupees", r.inr?.year, pct(r.inr?.year)], ["52-week low", r.low52, num(r.low52)], ["52-week high", r.high52, num(r.high52)],
  ]);
}

export function indexFact(r: Row): string {
  return line(`${r.index_name} (as of ${r.trade_date})`, [
    ["close", r.close, num(r.close)], ["change on the day", r.change_pct, pct(r.change_pct)], ["P/E", r.pe, num(r.pe)], ["P/B", r.pb, num(r.pb)], ["dividend yield", r.div_yield, `${num(r.div_yield)}%`],
  ]);
}

export function etfFact(row: Row): string {
  // A fund that pays its income out has a NAV return of nothing, which would read as having earned nothing.
  const still = paysOut({ kind: String(row.kind ?? ""), fund_nav: Number(row.fund_nav ?? NaN), ret_1y: has(row.ret_1y) ? Number(row.ret_1y) : null });
  const r: Row = still ? { ...row, ret_1y: null, ret_3y: null, ret_5y: null } : row;
  return line(`${r.name ?? r.symbol} (${r.symbol}), an ETF${r.underlying ? ` that follows ${r.underlying}` : ""} (as of ${String(r.as_of ?? r.nav_date ?? "").slice(0, 10)})`, [
    ["price", r.price, rupees(r.price)], ["change on the day", r.change_pct, pct(r.change_pct)], ["NAV", r.nav, rupees(r.nav)], ["price above or below NAV", r.premium_pct, pct(r.premium_pct)], ["NAV return in one year", r.ret_1y, pct(r.ret_1y)], ["NAV return a year over three years", r.ret_3y, pct(r.ret_3y)], ["NAV return a year over five years", r.ret_5y, pct(r.ret_5y)], ["value traded in the day", r.value, crore(Number(r.value) / 1e7)],
  ]);
}

export function npsFact(r: Row): string {
  const [fund] = npsFunds([r as unknown as NpsRow]);
  return line(`${fund.name}, a National Pension System scheme${fund.closed ? `, discontinued on ${SCHEME_A_CLOSED}` : ""} (NAV of ${r.nav_date})`, [
    ["NAV", r.nav, rupees(r.nav)], ["return in one year", r.ret_1y, pct(r.ret_1y)], ["return a year over three years", r.ret_3y, pct(r.ret_3y)], ["return a year over five years", r.ret_5y, pct(r.ret_5y)],
  ]);
}

export function trustFact(r: Row): string {
  const paid = Number(r.paid_1y ?? 0);
  return line(`${r.name} (${r.symbol}), ${r.kind === "reit" ? "a REIT" : "an InvIT"} on NSE (as of ${r.as_of})`, [
    ["price", r.price, rupees(r.price)], ["change on the day", r.change_pct, pct(r.change_pct)], ["paid per unit in the past year", paid > 0 ? paid : null, `${rupees(paid)} in ${r.payouts_1y} payouts`],
    ["that as a share of the price", paid > 0 ? paid : null, pct((paid / Number(r.price)) * 100)], ["latest ex-date", r.last_ex_date, `${r.last_ex_date}, ${rupees(r.last_amount)} per unit`], ["one-year low and high", r.high_52, `${rupees(r.low_52)} to ${rupees(r.high_52)}`],
  ]);
}

export function directorFact(r: Row): string {
  const seats = (r.seats ?? []) as Seat[];
  const boards = seats.map((s) => `${plainCompany(s.company)} (${[...s.roles, s.category].filter(Boolean).join(", ") || "director"}${s.since ? `, since ${s.since.slice(0, 7)}` : ""})`);
  return `${r.name}, director of ${seats.length} NSE-listed ${seats.length === 1 ? "company" : "companies"} by their latest governance reports: ${boards.join("; ")}`;
}

const MARKET_EVENTS_DAYS = 30;
export const marketEventsFact = (rows: readonly RecordEvent[]): string =>
  rows.length ? `Largest orders, acquisitions and other deals announced to NSE recently, at most ${MARKET_EVENTS_DAYS} days ago: ${rows.map((e) => `${e.company ? plainCompany(e.company) : e.symbol}: ${eventLine(e)}`).join("; ")}` : "";

export function goldBondFact(r: Row): string {
  return line(`Sovereign gold bond ${r.symbol}${r.matures_month ? `, repaid ${String(r.matures_month).slice(0, 7)}` : ""} (last traded ${r.traded_on ?? "N/A"})`, [
    ["price of one gram", r.price, rupees(r.price)], ["issue price", r.issue_price, rupees(r.issue_price)], ["change in a year", r.change_1y_pct, pct(r.change_1y_pct)],
  ]);
}

export function ipoFact(r: Row): string {
  const day = (v: unknown) => (v ? String(v) : null);
  const dates = [["opens", r.open_date], ["closes", r.close_date], ["allotment", r.allotment_date], ["listing", r.listing_date]].flatMap(([label, v]) => (day(v) ? [`${label} ${v}`] : []));
  const figures = line(`${r.name} IPO (${r.board ?? "board N/A"}, ${r.status})`, [
    ["price band", r.price_band_max, `₹${num(r.price_band_min ?? r.price_band_max)} to ₹${num(r.price_band_max)}`], ["lot", r.lot_size, `${num(r.lot_size, 0)} shares`], ["issue size", r.issue_size_crore, crore(r.issue_size_crore)],
    ["QIB subscription", r.subscription_qib, `${num(r.subscription_qib)} times`], ["NII subscription", r.subscription_nii, `${num(r.subscription_nii)} times`], ["retail subscription", r.subscription_retail, `${num(r.subscription_retail)} times`],
    ["listing price", r.listing_price, rupees(r.listing_price)],
  ]);
  return [figures, ...dates].join(", ");
}

const BOND_KINDS: Record<string, string> = { government: "Government bonds", treasury_bill: "Treasury bills", state: "State bonds", company: "Company bonds" };
export function bondSummaryFact(rows: readonly Row[]): string {
  return rows.map((r) => line(`${BOND_KINDS[r.kind] ?? r.kind} listed on NSE`, [["listed", r.listed, num(r.listed, 0)], [`traded on ${r.traded_on}`, r.traded, num(r.traded, 0)], ["value traded", r.value, rupees(r.value)]])).join("\n");
}

export function moversFact(rows: readonly Row[]): string {
  return rows.flatMap((r) => {
    const day = String(r.as_of ?? "").slice(0, 10);
    if (r.kind === "breadth") return [`NSE breadth on ${day}: ${num(r.payload?.advances, 0)} stocks rose, ${num(r.payload?.declines, 0)} fell, ${num(r.payload?.unchanged, 0)} unchanged`];
    const list = Array.isArray(r.payload) ? r.payload.slice(0, 5).map((s: Row) => `${s.name ?? s.symbol} ${pct(s.change_pct)} at ${rupees(s.price)}`) : [];
    return list.length ? [`Largest ${r.kind === "gainers" ? "rises" : "falls"} on NSE on ${day}: ${list.join(", ")}`] : [];
  }).join("\n");
}

// ---- reading ------------------------------------------------------------------

const FUND_COLUMNS = "scheme_code,scheme_name,slug,amc,plan,nav,nav_date,ret_1y,ret_3y,ret_5y,fund_category,fund_group";
/** The MCX contract that prices a world commodity in India. */
const MCX: Record<string, string> = { "GC=F": "GOLD", "SI=F": "SILVER", "CL=F": "CRUDEOIL", "BZ=F": "CRUDEOIL", "NG=F": "NATURALGAS", "HG=F": "COPPER" };

async function readFund(sb: Sb, slug: string): Promise<string> {
  const rows = await readRows<FundRow>(sb.from("mf_schemes").select(FUND_COLUMNS).eq("slug", slug));
  if (rows.length === 0) return "";
  const { fund_category: category, fund_group: group } = rows[0];
  const peers = await readRows<FundRow>(sb.from("mf_schemes").select(FUND_COLUMNS).eq("fund_category", category).eq("fund_group", group).eq("plan", "direct").order("scheme_code").limit(1000));
  return [fundFact(rows), ...(peers.length ? [categoryFact(category, peers)] : [])].join("\n");
}

async function readMarket(sb: Sb, symbol: string): Promise<string> {
  const contract = MCX[symbol];
  const [world, mcx] = await Promise.all([
    readRows(sb.from("world_instruments").select("row:stats->row").eq("symbol", symbol).limit(1)),
    contract ? readRows(sb.from("mcx_active_latest").select("symbol,trade_date,expiry,unit,close,change_pct").eq("symbol", contract).limit(1)) : Promise.resolve([]),
  ]);
  return [marketFact(world[0]?.row), ...mcx.map((r) => line(`MCX ${r.symbol} future of ${r.expiry} (as of ${r.trade_date})`, [["close", r.close, `₹${num(r.close)} for ${r.unit}`], ["change on the day", r.change_pct, pct(r.change_pct)]]))].filter(Boolean).join("\n");
}

const first = async (query: PromiseLike<{ data: Row[] | null }>, write: (r: Row) => string | null): Promise<string> => { const [row] = await readRows(query); return (row && write(row)) || ""; };

async function readStock(sb: Sb, m: SiteMatch, withRecord: boolean): Promise<string> {
  const [rows, record] = await Promise.all([
    readRows(sb.from("stock_lite_metrics").select("symbol,trade_date,close,change_pct,high_52,low_52,pe,market_cap_cr,deliv_per").eq("symbol", m.code).limit(1)),
    withRecord ? fetchCompanyRecord(sb, m.code, QUERY_MS).then(formatCompanyRecord).catch(() => "") : Promise.resolve(""),
  ]);
  return [stockFact(m.name, rows[0]), record].filter(Boolean).join("\n");
}

/** The stored figures on one named thing, as lines of text. */
function readFact(sb: Sb, m: SiteMatch, withRecord: boolean): Promise<string> {
  switch (m.kind) {
    case "stock": return readStock(sb, m, withRecord);
    case "fund": return readFund(sb, m.code);
    case "fund_category": return readRows<FundRow>(sb.from("mf_schemes").select(FUND_COLUMNS).eq("fund_category", m.code).eq("plan", "direct").order("scheme_code").limit(1000)).then((rows) => (rows.length ? categoryFact(m.code, rows) : ""));
    case "foreign": return first(sb.from("world_stocks").select("symbol,name,market,currency,price,price_inr,day,year,cap_usd,pe,pb,dividend_yield,roe,revenue_growth,as_of").eq("symbol", m.code).limit(1), foreignFact);
    case "market": return readMarket(sb, m.code);
    case "index": return first(sb.from("index_valuation_daily").select("index_name,trade_date,close,change_pct,pe,pb,div_yield").eq("index_name", m.code).order("trade_date", { ascending: false }).limit(1), indexFact);
    case "etf": return first(sb.from("etf_overview").select("symbol,name,kind,underlying,price,change_pct,nav,nav_date,fund_nav,premium_pct,ret_1y,ret_3y,ret_5y,value,as_of").eq("symbol", m.code).limit(1), etfFact);
    case "gold_bond": return first(sb.from("nse_gold_bonds").select("symbol,matures_month,issue_price,price,change_1y_pct,traded_on").eq("symbol", m.code).limit(1), goldBondFact);
    case "trust": return first(sb.from("trust_overview").select("*").eq("symbol", m.code).limit(1), trustFact);
    case "director": return first(sb.from("directors").select("name,seats").eq("slug", m.code).limit(1), directorFact);
    case "pension": return first(sb.from("nps_scheme_returns").select("*").eq("scheme_id", m.code).limit(1), npsFact);
    case "ipo": return first(sb.from("ipos").select("name,board,status,price_band_min,price_band_max,lot_size,issue_size_crore,open_date,close_date,allotment_date,listing_date,subscription_qib,subscription_nii,subscription_retail,listing_price").eq("slug", m.code).limit(1), ipoFact);
    case "bond": return Promise.resolve(`${m.name}: ${m.detail} (bonds, not shares). The page linked lists each with its coupon, maturity date and last traded price.`);
    case "unlisted": return Promise.resolve(`${m.name}: an unlisted company, not traded on an exchange. Its page on this site has what is published on it.`);
  }
}

/** Figures for a subject rather than a name: the day's movers, the bond market. */
async function readTopics(sb: Sb, question: string): Promise<string[]> {
  const movers = /\b(gainers?|losers?|movers?|advances?|declines?|breadth)\b/i.test(question);
  const bonds = /\b(bonds?|g-?secs?|gilts?|treasury bills?|t-bills?|debentures?|ncds?)\b/i.test(question);
  const deals = /\border (?:wins?|book|inflows?)\b|\borders? (?:won|received|bagged|announced)\b|\b(?:new|big|biggest|large|largest|latest|recent) (?:orders?|contracts?|acquisitions?|mergers?|takeovers?)\b/i.test(question);
  const since = new Date(Date.now() - MARKET_EVENTS_DAYS * 86_400_000).toISOString().slice(0, 10);
  return Promise.all([
    deals ? readRows<RecordEvent>(sb.from("company_events").select("symbol,company,kind,event_date,party,amount,title").gte("event_date", since).eq("is_update", false)
      .not("amount", "is", null).order("amount", { ascending: false }).limit(8)).then(marketEventsFact) : Promise.resolve(""),
    movers ? readRows(sb.from("market_snapshots").select("kind,as_of,payload").in("kind", ["gainers", "losers", "breadth"])).then(moversFact) : Promise.resolve(""),
    bonds ? readRows(sb.from("nse_bond_summary").select("kind,listed,traded_on,traded,value")).then(bondSummaryFact) : Promise.resolve(""),
  ]);
}

const namesIn = async (sb: Sb, question: string): Promise<SiteMatch[]> => {
  const terms = [...new Set(questionTerms(question).map((t) => t.term))];
  return terms.length ? pickMatches(question, await readRows<SiteMatch>(sb.rpc("match_site_names", { p_terms: terms })), MAX_NAMED) : [];
};

export type Lookup = { facts: string; links: SiteLink[] };

/**
 * The figures and pages for a question. One that names nothing ("and its P/E?") is about what the
 * reader's last question named, or the thing whose page they are on.
 */
export async function lookUp(sb: Sb, question: string, history: readonly ChatTurn[], route: string): Promise<Lookup> {
  const previous = [...history].reverse().find((t) => t.role === "user")?.text ?? "";
  const [here, asked] = await Promise.all([
    ITEM_PAGE.test(route) ? readRows<SiteMatch>(sb.from("site_index").select(MATCH_COLUMNS).eq("path", route).limit(1)) : Promise.resolve([]),
    namesIn(sb, question),
  ]);
  const named = asked.length > 0 || !previous ? asked : await namesIn(sb, previous);
  const subjects = [...new Map([...named, ...here].map((m) => [`${m.kind}|${m.code}`, m])).values()].slice(0, MAX_NAMED);
  const onStockPage = (m: SiteMatch) => m.kind === "stock" && m.path === route;
  const stocks = subjects.filter((m) => m.kind === "stock").length;
  const [facts, topics] = await Promise.all([
    Promise.all(subjects.filter((m) => !onStockPage(m)).map((m) => readFact(sb, m, stocks <= MAX_WITH_RECORD))),
    readTopics(sb, question),
  ]);
  const pages = pagesForQuestion(question).map((p) => ({ title: p.title, path: p.path }));
  const links = [...named.map((m) => ({ title: m.name, path: m.path })), ...pages].filter((l) => l.path !== route);
  return { facts: [...facts, ...topics].filter(Boolean).join("\n"), links: [...new Map(links.map((l) => [l.path, l])).values()].slice(0, MAX_LINKS) };
}
