/**
 * Which announcements count as an order, and which only tell of one again. A contract is often announced
 * twice, at the award and at the signing, so adding every notice up counts it twice. The view
 * counted_orders (20270103160000_order_rounding.sql) applies the same rules in SQL; change both together.
 */
export type OrderNotice = { symbol: string; event_date: string; party: string | null; amount: number | null; title: string | null; detail: string | null };

/** An award and its signed contract are weeks or a few months apart. */
export const REPEAT_DAYS = 180;
/** Shorter titles ("Supply of goods") are shared by orders that have nothing to do with each other. */
const MIN_TITLE = 40;
/** Compared this far, because "The Total Contracted Quantity under the contract is" opens two different contracts. */
const TITLE_CHARS = 120;
/** Two orders of ₹150 crore are common; two of ₹120,94,96,872 are one order. */
const ROUND_TO = 100_000;
/** An award told as ₹901.43 crore was signed as ₹901.4305797 crore: this far apart, and only with the same party and title. */
const ROUNDING = 0.01;
const LOWEST_BID = /(?:\b(?:emerged|declared|adjudged|become|became)\b.{0,40}|\bis (?:the )?)\b(?:L-?1\b|lowest bidder)/i;
/** "Received the letter of award after emerging as L1" is an order, whatever it says of the bid. */
const AWARDED = /\b(?:received|secured|bagged)\b.{0,60}\b(?:letter of (?:award|acceptance|intent)|LOA|LOI|work order|contract)\b|\b(?:has|have) been awarded\b/i;

const plain = (text: string | null): string => (text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const days = (from: string, to: string): number => (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;

/** The company made the lowest bid; the order itself has still to be given. */
export function isLowestBid(e: Pick<OrderNotice, "title" | "detail">): boolean {
  const text = `${e.title ?? ""} ${e.detail ?? ""}`;
  return LOWEST_BID.test(text) && !AWARDED.test(text);
}

function sameOrder(first: OrderNotice, later: OrderNotice): boolean {
  if (first.symbol !== later.symbol || first.amount === null || later.amount === null) return false;
  const gap = days(first.event_date, later.event_date);
  // Several orders of one size on one day are listed separately on purpose.
  if (gap <= 0 || gap > REPEAT_DAYS) return false;
  const [party, title] = [plain(first.party), plain(first.title).slice(0, TITLE_CHARS)];
  const sameParty = party !== "" && party === plain(later.party);
  const sameTitle = title.length >= MIN_TITLE && title === plain(later.title).slice(0, TITLE_CHARS);
  if (first.amount !== later.amount) return sameParty && sameTitle && Math.abs(first.amount - later.amount) <= ROUNDING * later.amount;
  return sameParty || sameTitle || first.amount % ROUND_TO !== 0;
}

/** The orders to count: each once, at its first announcement, and no bids. */
export function countedOrders<T extends OrderNotice>(orders: readonly T[]): T[] {
  const real = orders.filter((o) => !isLowestBid(o));
  return real.filter((o) => !real.some((first) => sameOrder(first, o)));
}
