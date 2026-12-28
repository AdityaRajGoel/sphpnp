import { money, wholeUnits, type Instrument } from "@/lib/market-pages";
import { plain, signed, type StoredInstrument, type StoredStats } from "@/lib/world-instruments";
import type { Faq } from "@/lib/market-page-copy";
import { shortDate } from "@/lib/market-data";

export type InstrumentKind = "company" | "index" | "future" | "fund" | "gauge" | "coin" | "stablecoin" | "commodity" | "currency" | "bond";

const GROUP_KIND: Record<string, InstrumentKind> = {
  companies: "company", coins: "coin", stablecoins: "stablecoin", energy: "commodity", metals: "commodity", farm: "commodity",
  rupee: "currency", pairs: "currency", dollar: "gauge", yields: "bond", futures: "future", sectors: "fund",
};

export function kindOf({ item, market }: Instrument): InstrumentKind {
  const group = market.groups.find((g) => g.items.includes(item))?.id;
  // Only companies have pages without being in the catalog.
  if (!group) return "company";
  if (GROUP_KIND[group]) return GROUP_KIND[group];
  return item.kind === "gauge" ? "gauge" : item.kind === "index" ? "index" : "fund";
}

const inGroup = ({ item, market }: Instrument, id: string) => market.groups.find((g) => g.id === id)?.items.includes(item) ?? false;

/** The name as it reads on its own page: "Energy" is a table row, "US energy shares (XLE)" a heading. */
export function headingOf(instrument: Instrument): string {
  const { item } = instrument;
  if (inGroup(instrument, "sectors")) return `US ${item.name.toLowerCase()} shares (${item.symbol})`;
  if (inGroup(instrument, "yields")) return `US ${item.name} yield`;
  if (inGroup(instrument, "rupee")) return `${item.name} to rupee`;
  if (instrument.market.slug === "etfs") return `${item.name} (${item.symbol})`;
  return item.name;
}

/** "AAPL" for a share or fund; Yahoo's own codes for indices and futures mean nothing to a reader. */
export function tickerOf(instrument: Instrument): string | null {
  const kind = kindOf(instrument);
  return kind === "company" || kind === "fund" ? instrument.item.symbol : null;
}

/** "EURINR=X" is euros in rupees, and "JPY=X" dollars in yen. */
export function currencyPairOf(symbol: string): { from: string; to: string } | null {
  const [, first, second] = /^([A-Z]{3})([A-Z]{3})?=X$/.exec(symbol) ?? [];
  if (!first) return null;
  return second ? { from: first, to: second } : { from: "USD", to: first };
}

const TITLE_MAX = 60;
const TITLES: Record<InstrumentKind, string[]> = {
  company: ["Share Price in Rupees, Results and Returns", "Share Price in Rupees and Results", "Share Price in Rupees", "Share Price"],
  index: ["Today: Level, Returns and 10-Year Chart", "Today: Level and Returns", "Today"],
  future: ["Today: Level and Returns", "Today"],
  fund: ["Price, Returns and 10-Year Chart", "Price and Returns", "Price"],
  gauge: ["Today: Level and 10-Year Chart", "Today"],
  coin: ["Price in INR Today, Returns and Risk", "Price in INR Today"],
  stablecoin: ["Price in INR Today"],
  commodity: ["Price Today in Dollars and Rupees", "Price Today"],
  currency: ["Rate Today and 10-Year Chart", "Rate Today"],
  bond: ["Today and 10-Year Chart", "Today"],
};
/** The longest wording that fits a search result. */
export function instrumentTitle(instrument: Instrument): string {
  const name = headingOf(instrument);
  const wordings = TITLES[kindOf(instrument)];
  return wordings.map((w) => `${name} ${w}`).find((t) => t.length <= TITLE_MAX) ?? `${name} ${wordings[wordings.length - 1]}`;
}

/** The start of the note about it, up to a full stop. */
const firstSentence = (note: string): string => note.match(/^.+?[.](?=\s+[A-Z]|$)/)?.[0] ?? note;
const DESCRIPTION_MAX = 170;
const CONTENTS: Record<InstrumentKind, string> = {
  company: "Share price in local currency and rupees, ten years of returns, results, dividends and similar companies.",
  index: "Level today, returns in local currency and rupees over ten years, calendar years, risk and a chart.",
  future: "Latest level, returns over ten years and a chart.",
  fund: "Price today, returns in local currency and rupees over ten years, calendar years and risk.",
  gauge: "Level today, its history over ten years and a chart.",
  coin: "Price in rupees and dollars, returns by year, how far it has fallen before, and tax in India.",
  stablecoin: "Price in rupees and dollars, how well it has held its peg, and tax in India.",
  commodity: "Price in dollars and rupees, returns by year, risk and a ten-year chart.",
  currency: "Rate today, a converter, changes by year and a ten-year chart.",
  bond: "Yield today, how it has moved over ten years, and a chart.",
};
export function instrumentDescription(instrument: Instrument, note: string): string {
  const name = headingOf(instrument);
  const contents = CONTENTS[kindOf(instrument)];
  if (!note) return `${name}: ${contents.charAt(0).toLowerCase()}${contents.slice(1)}`;
  const about = firstSentence(note);
  const whole = `${name}: ${about.charAt(0).toLowerCase() === about.charAt(0) || /^[A-Z]{2}/.test(about) ? about : about.charAt(0).toLowerCase() + about.slice(1)} ${contents}`;
  return whole.length <= DESCRIPTION_MAX ? whole : `${name}. ${contents}`;
}

/** The stored close as money in its own currency: "$230.10", "£139.16". */
export function closeText(stats: StoredStats, instrument: Instrument): string {
  const kind = instrument.item.kind ?? "price";
  if (kind === "yield") return `${stats.last.toFixed(2)}%`;
  if (kind !== "price" || !stats.currency) return plain(stats.last, "", kind === "rate" && stats.last < 10 ? 4 : 2);
  const local = wholeUnits(stats.last, stats.currency);
  return money(local.value, local.currency);
}

/** The name inside a sentence: "the S&P 500", "natural gas", but "Brent crude" and "Apple". */
export function spokenName(instrument: Instrument): string {
  const name = headingOf(instrument);
  const kind = kindOf(instrument);
  if (kind === "commodity") return /^(Brent|WTI)\b/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1);
  return kind === "index" || kind === "future" || kind === "gauge" || kind === "bond" ? `the ${name}` : name;
}

/** What the page's main figure is called above it. */
export const figureLabel = (instrument: Instrument): string =>
  ({ yield: "Latest yield", rate: "Latest rate", index: "Latest level", gauge: "Latest level", price: "Latest price" })[instrument.item.kind ?? "price"];

/** "S&P 500 futures were", "US energy shares were", but "Apple was". */
const isPlural = (instrument: Instrument): boolean => kindOf(instrument) === "future" || inGroup(instrument, "sectors");
const paysDividends = (instrument: Instrument): boolean => ["company", "index", "fund"].includes(kindOf(instrument));

const perYear = (value: number) => `${signed(value)} a year`;

/** What the past five years were for someone counting in rupees, beside the Nifty 50. */
function fiveYears(instrument: Instrument, stats: StoredStats, niftyY5: number | null): string | null {
  const own = stats.returns.y5;
  const inr = stats.inr?.y5 ?? null;
  if (own === null || inr === null) return null;
  const nifty = niftyY5 === null ? "" : ` The Nifty 50 returned ${perYear(niftyY5)}, before dividends.`;
  const owner = isPlural(instrument) ? "their" : "its";
  return `Over the five years to ${shortDate(stats.as_of)}, ${spokenName(instrument)} returned ${perYear(own)} in ${owner} own currency and ${perYear(inr)} in rupees${paysDividends(instrument) ? ", before dividends" : ""}.${nifty} Past returns say nothing certain about future ones.`;
}

/** A year and a half: longer than any yearly payer goes between dividends. */
const LAPSED_DAYS = 550;
function dividendFaq(name: string, [date, amount]: [string, number], currency: string, asOf: string | null): Faq {
  const lapsed = asOf !== null && Date.parse(asOf) - Date.parse(date) > LAPSED_DAYS * 86_400_000;
  const sum = `${money(amount, currency)} a share, on ${shortDate(date)}`;
  return { q: `Does ${name} pay a dividend?`, a: lapsed ? `Not lately. The last we have on record was ${sum}.` : `Yes. The latest was ${sum}. Dividends are never guaranteed.` };
}

const LRS = "Resident Indians can buy shares listed abroad under the Reserve Bank's Liberalised Remittance Scheme, through a broker that offers that market. The route described on this site, India INX Global Access, covers US-listed stocks and ETFs. Tax and charges apply.";

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function priceFaq(instrument: Instrument, stats: StoredStats): Faq {
  const name = spokenName(instrument);
  const close = closeText(stats, instrument);
  const rupees = stats.last_inr === null ? "" : `, about ${money(stats.last_inr, "INR")} at that day's exchange rate`;
  const day = shortDate(stats.as_of);
  const kind = kindOf(instrument);
  if (kind === "bond") return { q: `What is ${name} today?`, a: `It was ${close} on ${day}.` };
  if (kind === "currency") return { q: `What is the ${name} rate today?`, a: `It was ${close} on ${day}. The converter on this page uses the latest rate.` };
  if (kind === "company") return { q: `What is the ${name} share price in rupees?`, a: `${name} closed at ${close} on ${day}${rupees}.` };
  const per = instrument.item.unit ? ` per ${instrument.item.unit}` : "";
  const isLevel = kind === "index" || kind === "future" || kind === "gauge";
  const [is, was] = isPlural(instrument) ? ["are", "were"] : ["is", "was"];
  return { q: isLevel ? `What level ${is} ${name} at today?` : `What is the ${name} price today?`, a: `${capitalised(name)} ${was} at ${close}${per} on ${day}${rupees}.` };
}

const KIND_FAQ: Partial<Record<InstrumentKind, Faq[]>> = {
  coin: [
    { q: "How is crypto taxed in India?", a: "Gains are taxed at 30% plus surcharge and cess. Only the purchase cost can be deducted, a loss cannot be set off against any other income or carried forward, and 1% tax is deducted at source on transfers above a yearly limit." },
    { q: "Can I buy crypto through Rajat Finance?", a: "No. This page is for information only. We do not offer crypto trading, and crypto is not a regulated security in India." },
  ],
  commodity: [{ q: "Why is this different from the price in India?", a: "Indian contracts are quoted in rupees and Indian units and run to their own expiry dates, and the prices of metals such as gold and silver include import duty. The price here is a futures contract traded abroad, converted at the currency rate with nothing added." }],
  currency: [{ q: "Why does my bank give a different rate?", a: "This is the rate between banks in the currency market. Banks, cards and money changers add their own margin and charges." }],
  bond: [{ q: "Why do bond prices fall when yields rise?", a: "A bond's payments are fixed. When new bonds pay more, an older one paying less is worth less, so its price falls until its yield matches." }],
};

export function instrumentFaq(instrument: Instrument, stored: StoredInstrument | null | undefined, niftyY5: number | null): Faq[] {
  const kind = kindOf(instrument);
  const stats = stored?.stats;
  const name = spokenName(instrument);
  const paid = stored?.company?.dividends[0];
  const history = stats && (kind === "company" || kind === "index" || kind === "fund" || kind === "coin" || kind === "commodity") ? fiveYears(instrument, stats, niftyY5) : null;
  return [
    ...(stats ? [priceFaq(instrument, stats)] : []),
    ...(history ? [{ q: `What ${isPlural(instrument) ? "have" : "has"} ${name} returned in rupees?`, a: history }] : []),
    ...(paid && stored?.company?.dividend_currency ? [dividendFaq(name, paid, stored.company.dividend_currency, stats?.as_of ?? null)] : []),
    ...(typeof stored?.extra?.fund?.cost === "number" ? [{ q: `What does ${name} cost to hold?`, a: `${plain(stored.extra.fund.cost, "%", 2)} of the money invested a year, taken out of the fund's price a little each day. Broker and currency charges come on top.` }] : []),
    ...(kind === "company" ? [{ q: `Can I buy ${name} shares from India?`, a: LRS }] : []),
    ...(KIND_FAQ[kind === "stablecoin" ? "coin" : kind] ?? []),
  ];
}
