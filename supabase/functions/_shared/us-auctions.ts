/**
 * The US Treasury's auctions of its own bonds and bills, from TreasuryDirect: what is about to be
 * sold, and for each sale already held what was paid and who bought.
 */
const SERVICE = "https://www.treasurydirect.gov/TA_WS/securities";
export const auctionedUrl = `${SERVICE}/auctioned?format=json&days=120`;
export const announcedUrl = `${SERVICE}/announced?format=json&days=14`;

const KINDS: Record<string, string> = { Bill: "bill", CMB: "cash management bill", Note: "note", Bond: "bond", TIPS: "inflation-protected security", FRN: "floating-rate note" };
const BILLION = 1e9;
const GROUPS = ["indirectBidders", "directBidders", "primaryDealers"] as const;

export type RateKind = "yield" | "real" | "margin";
export type Offer = { cusip: string; date: string; issued: string; matures: string; label: string; /** Billions of dollars offered. */ amount: number };
export type AuctionResult = Offer & { rate: number; rateKind: RateKind; /** Dollars bid for each dollar sold. */ cover: number; /** Percent of competitive awards. */ indirect: number };
export type UsAuctions = { coming: Offer[]; results: AuctionResult[] };

type Row = Record<string, string | undefined>;

function list(json: unknown): Row[] {
  if (!Array.isArray(json)) throw new Error("TreasuryDirect's answer is not a list");
  return json as Row[];
}

function number(row: Row, field: string): number {
  const value = Number(row[field] || NaN);
  if (!Number.isFinite(value)) throw new Error(`TreasuryDirect: ${field} is not a number`);
  return value;
}

function day(row: Row, field: string): string {
  const value = row[field]?.slice(0, 10) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`TreasuryDirect: ${field} is not a date`);
  return value;
}

/** A bill goes by the time it has left; a note or bond by the term it was first sold with. */
function labelOf(row: Row): string {
  const bill = row.type === "Bill" || row.type === "CMB";
  const kind = row.cashManagementBill === "Yes" ? KINDS.CMB : KINDS[row.type ?? ""];
  const term = bill ? row.securityTerm : row.originalSecurityTerm;
  if (!kind || !term) throw new Error(`TreasuryDirect: unknown kind of security "${row.type}"`);
  return `${term} ${kind}${!bill && row.reopening === "Yes" ? ", reopened" : ""}`;
}

function offer(row: Row): Offer {
  if (!row.cusip) throw new Error("TreasuryDirect: cusip is missing");
  return { cusip: row.cusip, date: day(row, "competitiveAuctionCloseDate"), issued: day(row, "issueDate"), matures: day(row, "maturityDate"), label: labelOf(row), amount: number(row, "offeringAmount") / BILLION };
}

function rateOf(row: Row): { rate: number; rateKind: RateKind } {
  if (row.type === "FRN") return { rate: number(row, "highDiscountMargin"), rateKind: "margin" };
  if (row.type === "TIPS") return { rate: number(row, "highYield"), rateKind: "real" };
  // A bill's "investment rate" is the one comparable with a bond's yield.
  return { rate: number(row, row.type === "Bill" || row.type === "CMB" ? "investmentRate" : "highYield"), rateKind: "yield" };
}

function result(row: Row): AuctionResult {
  const [indirect, direct, dealers] = GROUPS.map((g) => number(row, `${g}CompetitiveParAwarded`));
  return { ...offer(row), ...rateOf(row), cover: number(row, "bidToCoverRatio"), indirect: Number(((indirect / (indirect + direct + dealers)) * 100).toFixed(1)) };
}

/** Results newest first, and what is announced but not yet auctioned, soonest first. */
export function parseAuctions(auctioned: unknown, announced: unknown, today: string): UsAuctions {
  // An auction held today has no figures until the afternoon there.
  const results = list(auctioned).filter((r) => r.bidToCoverRatio).map(result).sort((a, b) => b.date.localeCompare(a.date));
  if (results.length === 0) throw new Error("TreasuryDirect gave no results");
  const sold = new Set(results.map((r) => `${r.cusip} ${r.date}`));
  const coming = list(announced).filter((r) => !r.bidToCoverRatio).map(offer)
    .filter((o) => o.date >= today && !sold.has(`${o.cusip} ${o.date}`)).sort((a, b) => a.date.localeCompare(b.date));
  return { coming, results };
}
