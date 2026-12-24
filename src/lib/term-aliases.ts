/**
 * The labels pages actually print, mapped to glossary ids, so AutoTerm can give a plain
 * "P/E Ratio" or "EPS (TTM)" its definition without each page wrapping it by hand.
 * Keys are normalised by termIdFor: lower case, trailing ":" and "(TTM)" style notes removed.
 * Only unambiguous finance terms belong here: a bare "Price" or "Total" stays plain.
 */
export const TERM_ALIASES: Readonly<Record<string, string>> = {
  "market cap": "market-cap", "market capitalisation": "market-cap", "market capitalization": "market-cap", "mcap": "market-cap",
  "face value": "face-value", "ltp": "ltp", "last traded price": "ltp", "previous close": "previous-close", "prev close": "previous-close", "prev. close": "previous-close",
  "vwap": "vwap", "volume": "volume", "delivery %": "delivery-pct", "delivery": "delivery-pct", "delivery percentage": "delivery-pct",
  "52w high": "week-52", "52w low": "week-52", "52w range": "week-52", "52-week high": "week-52", "52-week low": "week-52", "52-week range": "week-52", "52 week high": "week-52", "52 week low": "week-52",
  "circuit": "circuit", "circuit limit": "circuit", "upper circuit": "circuit", "lower circuit": "circuit", "price band": "price-band",
  "free float": "free-float", "promoter holding": "promoter-holding", "promoters": "promoter-holding", "pledged": "pledge", "pledged shares": "pledge", "promoter pledge": "pledge",
  "fii": "fii-dii", "dii": "fii-dii", "fii/dii": "fii-dii", "fpi": "fpi", "bulk deal": "bulk-deal", "bulk deals": "bulk-deal", "block deal": "block-deal", "block deals": "block-deal",
  "ex-date": "ex-date", "ex date": "ex-date", "record date": "record-date", "isin": "isin", "cin": "cin", "lei": "lei", "beta": "beta", "india vix": "india-vix", "vix": "india-vix",
  "p/e": "pe", "p/e ratio": "pe", "pe": "pe", "pe ratio": "pe", "price to earnings": "pe", "p/b": "pb", "p/b ratio": "pb", "pb": "pb", "price to book": "pb", "p/s": "ps", "price to sales": "ps",
  "eps": "eps", "roe": "roe", "roce": "roce", "roa": "roa", "debt to equity": "de", "d/e": "de", "debt/equity": "de", "book value": "book-value", "book value per share": "book-value",
  "dividend yield": "dividend-yield", "div. yield": "dividend-yield", "payout ratio": "payout-ratio", "dividend payout": "payout-ratio",
  "ebitda": "ebitda", "opm": "operating-margin", "operating margin": "operating-margin", "npm": "net-margin", "net margin": "net-margin", "net profit margin": "net-margin",
  "interest coverage": "interest-coverage", "current ratio": "current-ratio", "working capital": "working-capital", "ev": "ev", "enterprise value": "ev", "ev/ebitda": "ev-ebitda",
  "peg": "peg", "peg ratio": "peg", "free cash flow": "fcf", "fcf": "fcf", "ttm": "ttm",
  "strike": "strike", "strike price": "strike", "premium": "premium", "expiry": "expiry", "lot size": "lot-size", "margin": "margin", "span margin": "span-margin",
  "open interest": "oi", "oi": "oi", "change in oi": "oi-change", "oi change": "oi-change", "chg in oi": "oi-change", "pcr": "pcr", "put-call ratio": "pcr", "put call ratio": "pcr",
  "max pain": "max-pain", "iv": "iv", "implied volatility": "iv", "rollover": "rollover", "basis": "basis", "mwpl": "mwpl", "ban period": "ban-period", "f&o ban": "ban-period",
  "annualised volatility": "annualised-volatility", "annualized volatility": "annualised-volatility",
  "issue price": "issue-price", "ipo price band": "ipo-price-band", "cut-off price": "cutoff-price", "cutoff price": "cutoff-price", "min. investment": "ipo-lot", "minimum investment": "ipo-lot",
  "fresh issue": "fresh-issue", "offer for sale": "fresh-issue", "ofs": "fresh-issue", "drhp": "drhp", "rhp": "drhp",
  "subscribed": "subscription", "subscription": "subscription", "overall subscription": "subscription", "qib": "qib", "qibs": "qib", "nii": "nii", "hni": "nii", "hni/nii": "nii", "retail": "retail-ipo", "rii": "retail-ipo",
  "anchor": "anchor", "anchor investors": "anchor", "allotment": "allotment", "allotment date": "allotment", "lock-in": "lock-in", "listing gain": "listing-gain", "gmp": "gmp", "grey market premium": "gmp",
  "repo rate": "repo", "repo": "repo", "sdf": "sdf", "msf": "msf", "crr": "crr", "slr": "slr", "cpi": "cpi", "cpi inflation": "cpi", "wpi": "wpi", "wpi inflation": "wpi", "iip": "iip", "gdp": "gdp", "gdp growth": "gdp",
  "t-bill": "tbill", "t-bills": "tbill", "g-sec": "gsec", "g-secs": "gsec", "10y g-sec": "gsec", "yield": "yield", "mibor": "mibor", "forex reserves": "forex-reserves", "fiscal deficit": "fiscal-deficit",
  "gift nifty": "gift-nifty", "nav": "nav", "aum": "aum", "expense ratio": "expense-ratio", "ter": "expense-ratio", "exit load": "exit-load", "tracking error": "tracking-error",
  "cagr": "cagr", "xirr": "xirr", "sip": "sip", "elss": "elss", "etf premium": "etf-premium", "premium/discount": "etf-premium", "icomdex": "icomdex",
};

/** Where a label is printed, when the same words mean something else there. */
export type TermContext = "ipo";

/**
 * On an IPO page "Price band" is the bidding range, not the daily circuit band a
 * listed share trades in, and "Lot size" is the application lot, not an F&O lot.
 */
export const IPO_TERM_ALIASES: Readonly<Record<string, string>> = {
  "price band": "ipo-price-band", "issue price band": "ipo-price-band", "lot size": "ipo-lot", "market lot": "ipo-lot", "minimum lot": "ipo-lot",
};

/** The glossary id for a printed label, or undefined. */
export function termIdFor(label: string, context?: TermContext): string | undefined {
  const key = label
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\((ttm|%|₹|₹ cr|cr|x|annual|annualised|consolidated|standalone|latest|fy\d*)\)\s*$/, "")
    .replace(/[:：]\s*$/, "")
    .trim();
  return (context === "ipo" ? IPO_TERM_ALIASES[key] : undefined) ?? TERM_ALIASES[key];
}
