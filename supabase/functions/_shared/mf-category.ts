/**
 * What kind of fund a scheme is, and its name as a reader would write it. AMFI labels
 * categories two ways at once: SEBI's older names ("Equity Scheme - Large Cap Fund") beside
 * newer ones ("Equity Schemes - Large Cap Fund", "Income/Debt Oriented Schemes - Liquid
 * Fund"), so everything groups by a normalised category instead. Pure: no I/O.
 */
export type MfGroup = "Equity" | "Hybrid" | "Debt" | "Index funds & ETFs" | "Fund of funds" | "Solution-oriented" | "Other";
export const MF_GROUPS: MfGroup[] = ["Equity", "Hybrid", "Debt", "Index funds & ETFs", "Fund of funds", "Solution-oriented", "Other"];

export type MfCategory = { group: MfGroup; name: string };

/** Ordered: the first matching rule wins, so the narrower patterns come first. */
const RULES: [RegExp, MfGroup, string][] = [
  [/etf/i, "Index funds & ETFs", ""],
  [/index funds?/i, "Index funds & ETFs", ""],
  [/fof overseas|investing overseas/i, "Fund of funds", "Overseas"],
  [/fof|fund of funds/i, "Fund of funds", "Domestic"],
  [/retirement/i, "Solution-oriented", "Retirement"],
  [/child/i, "Solution-oriented", "Children's"],
  [/life cycle/i, "Solution-oriented", "Life cycle"],
  [/elss|tax saver/i, "Equity", "ELSS (tax saver)"],
  [/large\s*&\s*mid/i, "Equity", "Large & Mid Cap"],
  [/large cap/i, "Equity", "Large Cap"],
  [/mid cap/i, "Equity", "Mid Cap"],
  [/small cap/i, "Equity", "Small Cap"],
  [/multi cap/i, "Equity", "Multi Cap"],
  [/flexi cap/i, "Equity", "Flexi Cap"],
  [/focused/i, "Equity", "Focused"],
  [/value fund/i, "Equity", "Value"],
  [/contra/i, "Equity", "Contra"],
  [/dividend yield/i, "Equity", "Dividend Yield"],
  [/aggressive hybrid/i, "Hybrid", "Aggressive Hybrid"],
  [/balanced advantage|dynamic asset/i, "Hybrid", "Balanced Advantage"],
  [/multi asset/i, "Hybrid", "Multi Asset"],
  [/equity savings/i, "Hybrid", "Equity Savings"],
  [/arbitrage/i, "Hybrid", "Arbitrage"],
  [/conservative hybrid/i, "Hybrid", "Conservative Hybrid"],
  [/balanced hybrid/i, "Hybrid", "Balanced Hybrid"],
  [/overnight/i, "Debt", "Overnight"],
  [/liquid/i, "Debt", "Liquid"],
  [/money market/i, "Debt", "Money Market"],
  [/ultra short/i, "Debt", "Ultra Short Duration"],
  [/short (duration|term)/i, "Debt", "Short Duration"],
  [/medium to long/i, "Debt", "Medium to Long Duration"],
  [/medium (duration|term)/i, "Debt", "Medium Duration"],
  [/long (duration|term)/i, "Debt", "Long Duration"],
  [/dynamic (bond|term)/i, "Debt", "Dynamic Bond"],
  [/corporate bond/i, "Debt", "Corporate Bond"],
  [/banking and psu/i, "Debt", "Banking & PSU"],
  [/credit risk/i, "Debt", "Credit Risk"],
  [/constant maturity/i, "Debt", "Gilt, 10-year constant maturity"],
  [/gilt/i, "Debt", "Gilt"],
  [/floating|floater/i, "Debt", "Floater"],
  [/^equity/i, "Equity", "Sectoral & Thematic"],
  [/^(income|debt)/i, "Debt", "Other debt"],
];

/** The ETF and index-fund kinds: Gold ETFs, Debt index funds, and so on. */
function indexOrEtfName(raw: string): string {
  if (/etf/i.test(raw)) {
    for (const kind of ["Gold", "Silver", "Equity", "Debt"]) if (new RegExp(`${kind} ETF`, "i").test(raw)) return `${kind} ETFs`;
    return "Other ETFs";
  }
  if (/debt/i.test(raw)) return "Debt index funds";
  if (/hybrid/i.test(raw)) return "Hybrid index funds";
  if (/equity/i.test(raw)) return "Equity index funds";
  return "Index funds";
}

export function normalizeCategory(raw: string): MfCategory {
  for (const [pattern, group, name] of RULES) {
    if (!pattern.test(raw)) continue;
    // A sectoral fund under a debt heading is debt, not equity thematic.
    if (name === "Sectoral & Thematic" && /debt|income/i.test(raw)) return { group: "Debt", name: "Other debt" };
    return { group, name: group === "Index funds & ETFs" ? indexOrEtfName(raw) : name };
  }
  if (/sectoral|thematic/i.test(raw)) return { group: /debt|income/i.test(raw) ? "Debt" : "Equity", name: /debt|income/i.test(raw) ? "Other debt" : "Sectoral & Thematic" };
  return { group: "Other", name: raw.split(" - ").pop()?.trim() || raw };
}

/** "HDFC Large Cap Fund - Growth Option - Direct Plan" -> "HDFC Large Cap Fund". */
export function cleanFundName(name: string): string {
  // Split on " - " or on a dash before a plan suffix ("Fund-Direct Plan"), never
  // inside a word: "Mid-Cap" used to come out as "Mid - Cap".
  const parts = name.split(/\s+-\s+|\s*-\s*(?=(?:direct|regular|growth|plan|option)\b)/i);
  const tail = /^(direct|regular|growth|plan|option|direct plan|regular plan|growth option|growth plan)\b/i;
  while (parts.length > 1 && tail.test(parts[parts.length - 1])) parts.pop();
  const cleaned = parts.join(" - ").trim();
  // One shouted word in an ordinary name ("BANDHAN Flexi Cap Fund") reads as a mistake too.
  return /[a-z]/.test(cleaned) ? cleaned.replace(SHOUTED, (word) => (FUND_ACRONYMS.has(word) ? word : titleCaseFundName(word))) : titleCaseFundName(cleaned);
}

/** Kept in capitals: fund-house and index acronyms seen in AMFI's all-caps names. */
const FUND_ACRONYMS = new Set([
  "SBI", "HDFC", "ICICI", "UTI", "DSP", "LIC", "HSBC", "IDFC", "IDBI", "IIFL", "PGIM", "JM", "NJ", "ITI", "BNP", "PPFAS",
  "ETF", "FOF", "ELSS", "PSU", "CPSE", "MNC", "ESG", "IT", "FMCG", "CRISIL", "IBX", "SDL", "BSE", "NSE", "MSCI", "NASDAQ",
  "AMC", "US", "EM", "AAA", "REIT", "TRI", "G-SEC", "IDCW", "1D",
]);
/** Longer than any fund-house initials AMFI uses, so it is a name in capitals. */
const SHOUTED = /\b[A-Z]{6,}\b/g;
const FUND_SMALL_WORDS = new Set(["of", "and", "the", "in", "to", "for", "on", "&"]);

/** "BANK OF INDIA FLEXI CAP FUND" -> "Bank of India Flexi Cap Fund"; acronyms stay capitals. */
function titleCaseFundName(name: string): string {
  return name.split(/\s+/).map((word, i) => {
    if (FUND_ACRONYMS.has(word) || /^[\d:.]+$/.test(word)) return word;
    const lower = word.toLowerCase();
    if (i > 0 && FUND_SMALL_WORDS.has(lower)) return lower;
    return lower.replace(/(^|[-(/])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase());
  }).join(" ");
}
