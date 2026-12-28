/** Longer than any run of market holidays: a share silent for this many days has stopped trading. */
const SILENT_DAYS = 14;
const DAY_MS = 86_400_000;

/** Why a symbol with trades or deals on record is not among NSE's company shares, as far as the record tells. */
export function offListNote(lastTrade: string | null, today: string): string {
  if (!lastTrade) return "NSE's list of company shares does not carry this symbol. It may be a trust or a rights entitlement, or the company may have merged, left the exchange or changed its symbol.";
  return Date.parse(today) - Date.parse(lastTrade) > SILENT_DAYS * DAY_MS
    ? "NSE no longer lists a share under this symbol. That happens when a company merges into another, leaves the exchange or changes its symbol."
    : "This trades on NSE, but not as a company's share: it is a fund, a trust or a rights entitlement, so there are no company figures to show.";
}
