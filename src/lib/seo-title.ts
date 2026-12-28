import { BRAND as SITE, TITLE_SUFFIX } from "@/config/brand";
import { priceSession } from "@/lib/price-session";

const SITE_NAME = SITE.name;
/**
 * The <title> for a stock page.
 *
 * Search results and answer engines clip a title past ~60 characters, and the
 * old template (`${name} (${SYMBOL})`) reached
 * 74 for Reliance alone. The symbol and the name are what a reader scans for, so the
 * brand gives way first and the end of a long name second.
 */
export const MAX_TITLE = 60;
const BRAND = SITE_NAME;

/** "Housing Development Finance Corporation" in 30 characters -> "Housing Development Finance…". */
export const cutAtWord = (text: string, room: number): string => {
  const cut = text.slice(0, Math.max(1, room - 1));
  return `${(/\s/.test(cut) ? cut.replace(/[\s,&-]+\S*$/, "").replace(/(?:[\s,&-]+(?:of|and|the|for|in))+$/i, "") : cut).trimEnd()}…`;
};

export function stockPageTitle(name: string | null | undefined, symbol: string): string {
  const ticker = symbol.toUpperCase();
  if (!name) return `${ticker} share price and financials | ${BRAND}`;

  const tail = ` (${ticker}) share price`;
  const short = name.replace(/\s+(?:limited|ltd\.?)$/i, "");
  // The brand goes first, then the end of the name, cut at a word: "Tata Motors Passenger Ve…"
  // read as broken, and Google prints the site's name above the title anyway.
  const whole = [`${short}${tail} | ${BRAND}`, `${short}${tail}`].find((t) => t.length <= MAX_TITLE);
  return whole ?? `${cutAtWord(short, MAX_TITLE - tail.length)}${tail}`;
}

const SITE_SUFFIX = TITLE_SUFFIX;

/**
 * Any page's <title>: the brand is appended only while the whole still fits.
 * Appending it to every title under 60 pushed 11 of 105 audited pages to 66-83
 * characters, clipped in results; Google shows the site name above the title
 * link anyway, so a long title does better without it.
 */
export function pageTitle(title: string): string {
  if (title.includes(SITE_NAME)) return title;
  return title.length + SITE_SUFFIX.length <= MAX_TITLE ? `${title}${SITE_SUFFIX}` : title;
}

const IST = "Asia/Kolkata";
const DESC_MIN = 110;
const DESC_MAX = 160;

/** "19 Dec" in IST, or null for a missing or unreadable timestamp. */
export function istDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00+05:30` : iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: IST });
}

/** "8:45 am" in IST, or null. */
export function istTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
}

/** "+0.35%" / "-1.20%". */
export const signedPct = (v: number, digits = 2): string => `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`;
/** "+88.5" / "-12". Indian digit grouping, at most two decimals. */
export const signedNum = (v: number): string => `${v >= 0 ? "+" : ""}${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
/** "25,412.5". */
export const levelNum = (v: number): string => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/** The first candidate within the 110-160 window search results show in full, else null. */
export const firstInWindow = (candidates: string[]): string | null =>
  candidates.find((c) => c.length >= DESC_MIN && c.length <= DESC_MAX) ?? null;

type Quote = { last: number; change: number | null; change_pct: number | null; as_of: string | null };

/** GIFT Nifty <title>: level, move and date; null without a quote. Never carries a verdict. */
export function giftNiftyTitle(gift: Quote | null): string | null {
  if (!gift) return null;
  const day = istDay(gift.as_of);
  const move = gift.change_pct != null ? ` (${signedPct(gift.change_pct)})` : "";
  return `GIFT Nifty Today: ${levelNum(gift.last)}${move}${day ? `, ${day}` : ""}`;
}

/** GIFT Nifty meta description from the quote and the Nifty 50's last level; null without a quote. */
export function giftNiftyDescription(gift: Quote | null, niftyLast: number | null): string | null {
  if (!gift) return null;
  const change = gift.change != null ? `, ${signedNum(gift.change)}${gift.change_pct != null ? ` (${signedPct(gift.change_pct)})` : ""}` : "";
  const time = istTime(gift.as_of);
  const asOf = time ? ` as of ${time} IST` : "";
  const gap = niftyLast !== null ? `, ${signedNum(gift.last - niftyLast)} pts vs the Nifty 50's last close` : "";
  const full = `GIFT Nifty today: ${levelNum(gift.last)}${change}${asOf}${gap}. Plus NSE pre-open movers in F&O stocks.`;
  if (full.length <= DESC_MAX) return full;
  const short = `GIFT Nifty today: ${levelNum(gift.last)}${change}${asOf}${gap}.`;
  return short.length <= DESC_MAX ? short : null;
}

/** The page's first sentence: the level and its time, when there is a quote. */
export function giftNiftyLead(gift: Quote | null): string | null {
  if (!gift) return null;
  const time = istTime(gift.as_of);
  return `GIFT Nifty is at ${levelNum(gift.last)}${time ? ` as of ${time} IST` : ""}.`;
}

/** Stock page meta description; falls back to null so the caller keeps its static sentence. */
export function stockMetaDescription(
  h: { name: string; symbol: string; price: number | null; change_pct: number | null; updated_at: string | null } | null,
): string | null {
  if (!h || h.price === null) return null;
  const day = h.updated_at ? istDay(priceSession(h.updated_at)) : null;
  const move = h.change_pct != null ? ` (${signedPct(h.change_pct)})` : "";
  const head = `${h.name} (NSE: ${h.symbol.toUpperCase()}) share price ₹${levelNum(h.price)}${move}`;
  const long = `${head}${day ? ` on ${day}` : ""}: market cap, P/E, quarterly results, shareholding and peers.`;
  const short = `${head}: market cap, P/E, results, shareholding and peers.`;
  return [long, `${long} Market data only, not advice.`, short, `${short} Market data only, not advice.`].find((c) => c.length >= DESC_MIN && c.length <= DESC_MAX) ?? null;
}

type IndexFacts = { title: string; count: number; close: number | null; changePct: number | null; pe: number | null; tradeDate: string | null };

/** Index page <title>, led by the words people search with ("nifty 500 stocks list"); the data's own year when no close is known. */
export function indexPageTitle(f: IndexFacts): string {
  const n = f.count || "";
  if (f.close) {
    return [`${f.title} Stocks List: All ${n} Companies, Level and P/E`, `${f.title} Stocks List: ${n} Companies, Level, P/E`]
      .find((t) => t.length <= MAX_TITLE) ?? `${f.title} Stocks List: ${n} Companies`;
  }
  const year = f.tradeDate?.slice(0, 4);
  return `${f.title} Stocks List${year ? ` ${year}` : ""}${n ? `: ${n} Companies` : ""}`;
}

/** Index page meta description leading with the close and its date; null to keep the page's own summary. */
export function indexMetaDescription(f: IndexFacts): string | null {
  const date = istDay(f.tradeDate);
  if (!f.close || !date) return null;
  const move = f.changePct != null ? ` (${signedPct(f.changePct)})` : "";
  const pe = f.pe ? `, P/E ${f.pe.toFixed(2)}` : "";
  const cols = `All ${f.count} stocks with price, market cap, P/E, P/B and ROE.`;
  return firstInWindow([`${f.title} closed at ${levelNum(f.close)}${move} on ${date}${pe}. ${cols}`, `${f.title} closed at ${levelNum(f.close)}${move} on ${date}. ${cols}`]);
}
