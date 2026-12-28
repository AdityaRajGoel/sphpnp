import { indiaHoursBySeason, localHours, middayBreak, tradingDays } from "@/lib/market-hours";
import { marketItems, type Market } from "@/lib/market-pages";

export type Faq = { q: string; a: string };

const listOf = (names: string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

const namesIn = (market: Market, group: string, max: number): string[] =>
  (market.groups.find((g) => g.id === group)?.items ?? []).slice(0, max).map((i) => i.name);

/** The exchange's hours in Indian time as a sentence, with both seasons where its clocks change. */
export function indiaHoursSentence(market: Market, year: number): string | null {
  if (!market.hours) return null;
  const { january, july } = indiaHoursBySeason(market.hours, year);
  return january === july
    ? `${market.hours.exchange} trades from ${january} Indian time, ${tradingDays(market.hours)}.`
    : `${market.hours.exchange} trades from ${january} Indian time in January and ${july} in July, ${tradingDays(market.hours)}.`;
}

const LIVE: Faq = {
  q: "Are these prices live?",
  a: "They refresh every five minutes while the page is open, but exchanges release prices with a delay that is often fifteen minutes or more. They are for information, not for placing orders.",
};

const ASSET_FAQ: Record<string, Faq[]> = {
  crypto: [
    { q: "Is crypto legal in India?", a: "Buying and holding it is not banned, but no law regulates it as an investment and it is not legal tender. Exchanges have to register with the Financial Intelligence Unit under the anti-money-laundering rules. If something goes wrong there may be no regulator to turn to." },
    { q: "How is crypto taxed in India?", a: "Gains are taxed at 30% plus surcharge and cess, whatever your income slab. Only the purchase cost can be deducted, a loss cannot be set off against any other income or carried forward, and 1% tax is deducted at source on transfers above a yearly limit." },
    { q: "What is a stablecoin?", a: "A coin meant to stay worth one US dollar, backed by reserves its issuer holds. It is only as safe as those reserves: some have lost their peg, and one large stablecoin collapsed completely in 2022." },
    { q: "Can I buy crypto through Rajat Finance?", a: "No. We do not offer crypto trading. The prices are here for information, beside the other markets on this site." },
  ],
  currencies: [
    { q: "Why does my bank's rate differ from the one here?", a: "These are rates between banks in the currency market. Banks, cards and money changers add their own margin and charges, so the rate you are given will be different." },
    { q: "What does it mean when the dollar rises against the rupee?", a: "One dollar costs more rupees than before: the rupee has weakened. Imports such as crude oil then cost more in rupees, and exporters earn more rupees for the same dollars." },
    { q: "What is the US Dollar Index?", a: "It measures the dollar against six currencies: the euro, yen, pound, Canadian dollar, Swedish krona and Swiss franc. The euro has the largest weight. The rupee is not in it." },
  ],
  commodities: [
    { q: "Why do these prices differ from MCX?", a: "MCX contracts are in rupees and in Indian units, such as gold per 10 grams, and their prices include import duty. These are futures traded in New York and Chicago, in dollars and in their own units." },
    { q: "What is a front-month future?", a: "The contract closest to its delivery date, which is usually the most traded. When it expires the price moves on to the next month's contract, which can make a small jump on a chart." },
    { q: "What is the difference between Brent and WTI?", a: "Both are benchmark crude oils. Brent comes from the North Sea and is the reference for most of the oil sold internationally; WTI is priced at Cushing, Oklahoma, in the United States." },
  ],
  etfs: [
    { q: "What is an ETF?", a: "A fund that trades on an exchange like a share. Most hold every company or bond in an index, so buying one share buys a small piece of all of them." },
    { q: "Can I buy these from India?", a: "Yes, through an overseas trading account, under the RBI's Liberalised Remittance Scheme. Its yearly limit and the tax collected when money is sent abroad apply. Our page on investing abroad has the details." },
    { q: "How do these differ from Indian ETFs?", a: "They are priced in dollars and run under US rules, so a holder in India also carries the change in the rupee. Indian ETFs, including a few that follow US indices, are bought in rupees on NSE and BSE." },
    { q: "Why can two funds on the same index have different prices?", a: "The price depends on how many shares the fund was cut into, not on which is cheaper. Compare the yearly cost and the returns." },
  ],
  bonds: [
    { q: "What is the yield curve?", a: "A line through what the US government pays to borrow for different lengths of time on the same day. It usually slopes up, because lenders ask for more to lend for longer." },
    { q: "Why do bond prices fall when yields rise?", a: "A bond's payments are fixed. When new bonds pay more, an older one paying less is worth less, so its price falls until its yield matches." },
    { q: "Why do US yields matter in India?", a: "They are the return the world can earn on US government debt. When they move, foreign money moving into or out of Indian shares and bonds, and the rupee, often respond." },
  ],
};

function countryFaq(market: Market, year: number): Faq[] {
  const hours = market.hours!;
  const at = Date.UTC(year, 0, 15, 12);
  const rest = middayBreak(hours);
  const names = namesIn(market, "indices", 4).filter((n) => !/\bETF\b|futures/.test(n));
  return [
    { q: `When does the ${market.label} stock market open in Indian time?`, a: `${indiaHoursSentence(market, year)} In ${hours.city} that is ${localHours(hours, at)}${rest ? `, with a break from ${rest}` : ""}.` },
    ...(names.length > 0 ? [{ q: `Which index is followed for ${market.name}?`, a: `${listOf(names)}. ${names.length > 1 ? "They are" : "It is"} measured in points, so ${names.length > 1 ? "they have" : "it has"} returns but no price in rupees.` }] : []),
    { q: "Why are the returns different in rupees?", a: `An Indian investor earns the share's move and the currency's. If a share rises 5% while its currency falls 5% against the rupee, almost nothing is left in rupees. Choose the Indian rupee above the tables to see returns that way.` },
    { q: `Can I buy ${market.label} shares from India?`, a: "Resident Indians can buy shares listed abroad under the Reserve Bank's Liberalised Remittance Scheme, through a broker that offers that market. The route described on this site, India INX Global Access, covers US-listed stocks and ETFs. Tax and charges apply." },
  ];
}

export const marketFaq = (market: Market, year: number): Faq[] => [
  ...(market.type === "country" ? countryFaq(market, year) : ASSET_FAQ[market.slug] ?? []),
  LIVE,
];

/** 110 to 160 characters where the names allow: what the page lists, then what it does with it. */
const DESCRIPTION_MAX = 175;

export function marketDescription(market: Market): string {
  if (market.slug === "crypto") return "Bitcoin, Ethereum, Solana and other coin prices in rupees or dollars, ten-year returns, the Fear and Greed index, and how India taxes crypto.";
  if (market.slug === "currencies") return "Live rates for the dollar, euro, pound, dirham and more against the rupee, a converter for 40 currencies, and charts of up to ten years.";
  if (market.slug === "commodities") return "Crude oil, natural gas, gold, silver, copper, wheat and sugar prices on world exchanges, in dollars or rupees, with charts of up to ten years.";
  if (market.slug === "etfs") return `Prices of ${marketItems(market).length} US-listed ETFs in dollars or rupees: S&P 500, Nasdaq 100, world, India, bond, gold and bitcoin funds, with yearly cost and size.`;
  if (market.slug === "bonds") return "US Treasury yields from one month to thirty years, the yield curve against a month and a year ago, and charts of up to ten years.";
  const index = namesIn(market, "indices", 2).filter((n) => !/\bETF\b/.test(n));
  // Search results cut a description off at about this length; long company names leave room for fewer.
  const write = (firms: number): string => `${listOf(index)} today, with ${namesIn(market, "companies", firms).join(", ")} and more in local currency or rupees, trading hours in Indian time and ten-year charts.`;
  return [3, 2].map(write).find((text) => text.length <= DESCRIPTION_MAX) ?? write(1);
}
