/**
 * The markets on /global-markets/<slug>: what each page lists, when its exchange
 * trades and which World Bank country it reads. One list for the page, the
 * switcher and fetch-market, so the function never quotes a symbol the
 * site does not show.
 *
 * The indices, funds, rates and commodities all answered from the VPS on 27 Dec 2026. The Dubai, Abu Dhabi and
 * Saudi indices come with the latest day only, so those pages also carry a
 * country fund that has a history to chart.
 *
 * Trading hours are the regular session in the exchange's own time, checked
 * 27 Dec 2026; extended sessions (New York, Seoul) are left out.
 */

import { COMPANIES, type Sector } from "./market-companies.ts";
import { itemSlug } from "./item-slug.ts";

/**
 * What a row's figure is: a price in money unless said otherwise.
 *   index  points, so it has rupee returns but no rupee price
 *   gauge  a level such as the VIX, with no currency view at all
 *   yield  percent, so its changes are points, never a percentage of a percentage
 *   rate   an exchange rate
 */
export type ItemKind = "price" | "index" | "gauge" | "yield" | "rate";
export type MarketItem = {
  symbol: string;
  name: string;
  kind?: ItemKind;
  currency?: string;
  /** What the price buys: "barrel". */
  unit?: string;
  /** Companies only: the line of business that picks their peers. */
  sector?: Sector;
};
export type MarketGroup = { id: string; title: string; note?: string; items: MarketItem[] };
type Sessions = [string, string][];
export type TradingHours = {
  exchange: string;
  city: string;
  timeZone: string;
  /** 0 = Sunday. */
  days: number[];
  /** Local wall-clock sessions, "HH:MM"; two when the exchange stops for lunch. */
  sessions: Sessions;
  /** Fridays, where prayers or the Sabbath change them. */
  friday?: Sessions;
  /** Brazil and Mexico keep no summer time but move their hours with New York's. */
  usSummer?: Sessions;
};
export type MarketRegion = "asia" | "europe" | "americas" | "mea" | "assets";
export const MARKET_REGIONS: { id: MarketRegion; label: string }[] = [
  { id: "asia", label: "Asia Pacific" },
  { id: "europe", label: "Europe" },
  { id: "americas", label: "Americas" },
  { id: "mea", label: "Middle East & Africa" },
  { id: "assets", label: "Crypto, currencies, commodities, funds" },
];
export type Market = {
  slug: string;
  /** In sentences: "the United States". */
  name: string;
  /** On the switcher: "US". */
  label: string;
  type: "country" | "asset";
  region: MarketRegion;
  heading: string;
  seoTitle: string;
  lead: string;
  /** The country code its rows carry on the world board, so they can link here. */
  boardCountry?: string;
  /** ISO 4217, for the rupee rate. */
  currency?: string;
  /** World Bank country code; Taiwan is not in its data. */
  worldBank?: string;
  hours?: TradingHours;
  /** Trades every day of the week, so a week is seven closes and a year 365. */
  everyDay?: true;
  groups: MarketGroup[];
};

const items = (rows: [string, string][], kind?: ItemKind): MarketItem[] => rows.map(([symbol, name]) => ({ symbol, name, ...(kind ? { kind } : {}) }));
const perUnit = (rows: [string, string, string][]): MarketItem[] => rows.map(([symbol, name, unit]) => ({ symbol, name, unit }));
/** Funds sit among the indices but are priced in money. */
const FUND = /\bETF\b/;
/** Yahoo gives these four the latest day and no history, which is a row in a table and not enough for a page. */
const LATEST_ONLY = new Set(["DFMGI.AE", "FADGI.FGI", "^TASI.SR", "^SET.BK"]);
const indices = (rows: MarketItem[]): MarketGroup => ({
  id: "indices", title: "Indices", items: rows.map((r) => (r.kind || FUND.test(r.name) ? r : { ...r, kind: "index" })),
});
const companies = (market: string): MarketGroup => ({
  id: "companies", title: "Major companies", note: "A selection of large listed companies, not a ranking.",
  items: COMPANIES[market].map(([symbol, name, sector]) => ({ symbol, name, sector })),
});
const WEEKDAYS = [1, 2, 3, 4, 5];

export const MARKETS: Market[] = [
  {
    slug: "us", name: "the United States", label: "US", type: "country", region: "americas", boardCountry: "US", currency: "USD", worldBank: "USA",
    heading: "US stock market today",
    seoTitle: "US Stock Market Today: S&P 500, Nasdaq, Dow Jones",
    lead: "Wall Street's main indices, index futures, the eleven S&P 500 sectors and major US companies.",
    hours: { exchange: "NYSE and Nasdaq", city: "New York", timeZone: "America/New_York", days: WEEKDAYS, sessions: [["09:30", "16:00"]] },
    groups: [
      indices([...items([["^GSPC", "S&P 500"], ["^IXIC", "Nasdaq Composite"], ["^NDX", "Nasdaq 100"], ["^DJI", "Dow Jones"], ["^RUT", "Russell 2000"]]), { symbol: "^VIX", name: "CBOE VIX", kind: "gauge" }]),
      { id: "futures", title: "Index futures", note: "Futures trade almost round the clock on weekdays, so they move while Wall Street is shut.", items: items([["ES=F", "S&P 500 futures"], ["NQ=F", "Nasdaq 100 futures"], ["YM=F", "Dow Jones futures"]], "index") },
      { id: "sectors", title: "S&P 500 sectors", note: "Each sector is shown through the SPDR fund that tracks it.", items: items([["XLK", "Technology"], ["XLF", "Financials"], ["XLV", "Health care"], ["XLY", "Consumer discretionary"], ["XLP", "Consumer staples"], ["XLE", "Energy"], ["XLI", "Industrials"], ["XLB", "Materials"], ["XLU", "Utilities"], ["XLRE", "Real estate"], ["XLC", "Communication services"]]) },
      companies("us"),
    ],
  },
  {
    slug: "uk", name: "the United Kingdom", label: "UK", type: "country", region: "europe", boardCountry: "GB", currency: "GBP", worldBank: "GBR",
    heading: "UK stock market today",
    seoTitle: "UK Stock Market Today: FTSE 100 and FTSE 250",
    lead: "The FTSE 100, the FTSE 250 and major companies listed in London.",
    hours: { exchange: "The London Stock Exchange", city: "London", timeZone: "Europe/London", days: WEEKDAYS, sessions: [["08:00", "16:30"]] },
    groups: [
      indices(items([["^FTSE", "FTSE 100"], ["^FTMC", "FTSE 250"]])),
      companies("uk"),
    ],
  },
  {
    slug: "uae", name: "the United Arab Emirates", label: "UAE", type: "country", region: "mea", currency: "AED", worldBank: "ARE",
    heading: "UAE stock market today",
    seoTitle: "UAE Stock Market Today: Dubai DFM and Abu Dhabi ADX",
    lead: "Dubai's DFM index, Abu Dhabi's ADX index and major companies listed in Dubai.",
    hours: { exchange: "The Dubai Financial Market", city: "Dubai", timeZone: "Asia/Dubai", days: WEEKDAYS, sessions: [["10:00", "15:00"]] },
    groups: [
      { ...indices(items([["DFMGI.AE", "DFM General Index (Dubai)"], ["FADGI.FGI", "FTSE ADX General (Abu Dhabi)"], ["UAE", "iShares MSCI UAE ETF"]])), note: "The two exchange indices come with the latest day only. The fund is listed in New York and tracks UAE shares in dollars." },
      companies("uae"),
    ],
  },
  {
    slug: "saudi-arabia", name: "Saudi Arabia", label: "Saudi Arabia", type: "country", region: "mea", currency: "SAR", worldBank: "SAU",
    heading: "Saudi stock market today",
    seoTitle: "Saudi Stock Market Today: Tadawul TASI Index",
    lead: "The Tadawul All Share Index and major companies listed in Riyadh.",
    hours: { exchange: "The Saudi Exchange (Tadawul)", city: "Riyadh", timeZone: "Asia/Riyadh", days: [0, 1, 2, 3, 4], sessions: [["10:00", "15:00"]] },
    groups: [
      { ...indices(items([["^TASI.SR", "Tadawul All Share (TASI)"], ["KSA", "iShares MSCI Saudi Arabia ETF"]])), note: "The exchange index comes with the latest day only. The fund is listed in New York and tracks Saudi shares in dollars." },
      companies("saudi-arabia"),
    ],
  },
  {
    slug: "singapore", name: "Singapore", label: "Singapore", type: "country", region: "asia", boardCountry: "SG", currency: "SGD", worldBank: "SGP",
    heading: "Singapore stock market today",
    seoTitle: "Singapore Stock Market Today: Straits Times Index",
    lead: "The Straits Times Index and major companies listed on SGX.",
    hours: { exchange: "The Singapore Exchange (SGX)", city: "Singapore", timeZone: "Asia/Singapore", days: WEEKDAYS, sessions: [["09:00", "12:00"], ["13:00", "17:00"]] },
    groups: [
      indices(items([["^STI", "Straits Times Index"]])),
      companies("singapore"),
    ],
  },
  {
    slug: "japan", name: "Japan", label: "Japan", type: "country", region: "asia", boardCountry: "JP", currency: "JPY", worldBank: "JPN",
    heading: "Japan stock market today",
    seoTitle: "Japan Stock Market Today: Nikkei 225 Index",
    lead: "The Nikkei 225, its futures and major companies listed in Tokyo.",
    hours: { exchange: "The Tokyo Stock Exchange", city: "Tokyo", timeZone: "Asia/Tokyo", days: WEEKDAYS, sessions: [["09:00", "11:30"], ["12:30", "15:30"]] },
    groups: [
      { ...indices(items([["^N225", "Nikkei 225"], ["1306.T", "TOPIX ETF (Nomura)"], ["NIY=F", "Nikkei futures (CME, yen)"]])), note: "TOPIX is shown through the Nomura fund that tracks it." },
      companies("japan"),
    ],
  },
  {
    slug: "hong-kong", name: "Hong Kong", label: "Hong Kong", type: "country", region: "asia", boardCountry: "HK", currency: "HKD", worldBank: "HKG",
    heading: "Hong Kong stock market today",
    seoTitle: "Hong Kong Stock Market Today: Hang Seng Index",
    lead: "The Hang Seng, the Hang Seng China Enterprises index and major companies listed in Hong Kong.",
    hours: { exchange: "The Hong Kong Exchange (HKEX)", city: "Hong Kong", timeZone: "Asia/Hong_Kong", days: WEEKDAYS, sessions: [["09:30", "12:00"], ["13:00", "16:00"]] },
    groups: [
      indices(items([["^HSI", "Hang Seng"], ["^HSCE", "Hang Seng China Enterprises"]])),
      companies("hong-kong"),
    ],
  },
  {
    slug: "china", name: "China", label: "China", type: "country", region: "asia", boardCountry: "CN", currency: "CNY", worldBank: "CHN",
    heading: "China stock market today",
    seoTitle: "China Stock Market Today: Shanghai and Shenzhen Index",
    lead: "The Shanghai and Shenzhen indices and major companies listed on the mainland.",
    hours: { exchange: "The Shanghai and Shenzhen exchanges", city: "Shanghai", timeZone: "Asia/Shanghai", days: WEEKDAYS, sessions: [["09:30", "11:30"], ["13:00", "15:00"]] },
    groups: [
      indices(items([["000001.SS", "SSE Composite"], ["399001.SZ", "Shenzhen Component"]])),
      companies("china"),
    ],
  },
  {
    slug: "south-korea", name: "South Korea", label: "South Korea", type: "country", region: "asia", boardCountry: "KR", currency: "KRW", worldBank: "KOR",
    heading: "South Korea stock market today",
    seoTitle: "South Korea Stock Market Today: KOSPI and KOSDAQ",
    lead: "The KOSPI, the KOSDAQ and major companies listed in Seoul.",
    hours: { exchange: "The Korea Exchange", city: "Seoul", timeZone: "Asia/Seoul", days: WEEKDAYS, sessions: [["09:00", "15:30"]] },
    groups: [
      indices(items([["^KS11", "KOSPI"], ["^KQ11", "KOSDAQ"]])),
      companies("south-korea"),
    ],
  },
  {
    slug: "taiwan", name: "Taiwan", label: "Taiwan", type: "country", region: "asia", boardCountry: "TW", currency: "TWD",
    heading: "Taiwan stock market today",
    seoTitle: "Taiwan Stock Market Today: TAIEX Index and TSMC",
    lead: "The TAIEX and major companies listed in Taipei, led by the chip makers.",
    hours: { exchange: "The Taiwan Stock Exchange", city: "Taipei", timeZone: "Asia/Taipei", days: WEEKDAYS, sessions: [["09:00", "13:30"]] },
    groups: [
      indices(items([["^TWII", "TAIEX"]])),
      companies("taiwan"),
    ],
  },
  {
    slug: "australia", name: "Australia", label: "Australia", type: "country", region: "asia", boardCountry: "AU", currency: "AUD", worldBank: "AUS",
    heading: "Australia stock market today",
    seoTitle: "Australia Stock Market Today: ASX 200 Index",
    lead: "The ASX 200, the All Ordinaries and major companies listed on the ASX.",
    hours: { exchange: "The Australian Securities Exchange (ASX)", city: "Sydney", timeZone: "Australia/Sydney", days: WEEKDAYS, sessions: [["10:00", "16:00"]] },
    groups: [
      indices(items([["^AXJO", "S&P/ASX 200"], ["^AORD", "All Ordinaries"]])),
      companies("australia"),
    ],
  },
  {
    slug: "canada", name: "Canada", label: "Canada", type: "country", region: "americas", boardCountry: "CA", currency: "CAD", worldBank: "CAN",
    heading: "Canada stock market today",
    seoTitle: "Canada Stock Market Today: S&P/TSX Composite",
    lead: "The S&P/TSX Composite and major companies listed in Toronto.",
    hours: { exchange: "The Toronto Stock Exchange", city: "Toronto", timeZone: "America/Toronto", days: WEEKDAYS, sessions: [["09:30", "16:00"]] },
    groups: [
      indices(items([["^GSPTSE", "S&P/TSX Composite"]])),
      companies("canada"),
    ],
  },
  {
    slug: "germany", name: "Germany", label: "Germany", type: "country", region: "europe", boardCountry: "DE", currency: "EUR", worldBank: "DEU",
    heading: "Germany stock market today",
    seoTitle: "Germany Stock Market Today: DAX, MDAX and TecDAX",
    lead: "The DAX family of indices and major companies listed in Frankfurt.",
    hours: { exchange: "Xetra", city: "Frankfurt", timeZone: "Europe/Berlin", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^GDAXI", "DAX"], ["^MDAXI", "MDAX"], ["^TECDAX", "TecDAX"], ["^SDAXI", "SDAX"]])),
      companies("germany"),
    ],
  },
  {
    slug: "france", name: "France", label: "France", type: "country", region: "europe", boardCountry: "FR", currency: "EUR", worldBank: "FRA",
    heading: "France stock market today",
    seoTitle: "France Stock Market Today: CAC 40 Index",
    lead: "The CAC 40 and major companies listed in Paris.",
    hours: { exchange: "Euronext Paris", city: "Paris", timeZone: "Europe/Paris", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^FCHI", "CAC 40"]])),
      companies("france"),
    ],
  },
  {
    slug: "europe", name: "Europe", label: "Europe", type: "country", region: "europe", currency: "EUR", worldBank: "EMU",
    heading: "European stock markets today",
    seoTitle: "European Stock Markets Today: Euro Stoxx 50, Stoxx 600",
    lead: "The Euro Stoxx 50 and Stoxx 600, the main national indices and major European companies.",
    hours: { exchange: "Most euro-area exchanges", city: "Paris and Frankfurt", timeZone: "Europe/Paris", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices([
        { symbol: "^STOXX50E", name: "Euro Stoxx 50", currency: "EUR" },
        ...items([["^STOXX", "Stoxx Europe 600"], ["^N100", "Euronext 100"], ["^GDAXI", "DAX (Germany)"], ["^FCHI", "CAC 40 (France)"], ["^FTSE", "FTSE 100 (UK)"], ["FTSEMIB.MI", "FTSE MIB (Italy)"], ["^IBEX", "IBEX 35 (Spain)"], ["^SSMI", "SMI (Switzerland)"], ["^AEX", "AEX (Netherlands)"]]),
      ]),
      companies("europe"),
    ],
  },
  {
    slug: "switzerland", name: "Switzerland", label: "Switzerland", type: "country", region: "europe", boardCountry: "CH", currency: "CHF", worldBank: "CHE",
    heading: "Switzerland stock market today",
    seoTitle: "Switzerland Stock Market Today: SMI Index",
    lead: "The Swiss Market Index, the wider SPI and major companies listed in Zurich.",
    hours: { exchange: "The SIX Swiss Exchange", city: "Zurich", timeZone: "Europe/Zurich", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^SSMI", "Swiss Market Index (SMI)"], ["^SSHI", "Swiss Performance Index (SPI)"]])),
      companies("switzerland"),
    ],
  },
  {
    slug: "italy", name: "Italy", label: "Italy", type: "country", region: "europe", boardCountry: "IT", currency: "EUR", worldBank: "ITA",
    heading: "Italy stock market today",
    seoTitle: "Italy Stock Market Today: FTSE MIB Index",
    lead: "The FTSE MIB and major companies listed in Milan.",
    hours: { exchange: "Borsa Italiana", city: "Milan", timeZone: "Europe/Rome", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["FTSEMIB.MI", "FTSE MIB"]])),
      companies("italy"),
    ],
  },
  {
    slug: "spain", name: "Spain", label: "Spain", type: "country", region: "europe", boardCountry: "ES", currency: "EUR", worldBank: "ESP",
    heading: "Spain stock market today",
    seoTitle: "Spain Stock Market Today: IBEX 35 Index",
    lead: "The IBEX 35 and major companies listed in Madrid.",
    hours: { exchange: "The Madrid Stock Exchange (BME)", city: "Madrid", timeZone: "Europe/Madrid", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^IBEX", "IBEX 35"]])),
      companies("spain"),
    ],
  },
  {
    slug: "netherlands", name: "the Netherlands", label: "Netherlands", type: "country", region: "europe", boardCountry: "NL", currency: "EUR", worldBank: "NLD",
    heading: "Netherlands stock market today",
    seoTitle: "Netherlands Stock Market Today: AEX Index and ASML",
    lead: "The AEX, the mid-cap AMX and major companies listed in Amsterdam.",
    hours: { exchange: "Euronext Amsterdam", city: "Amsterdam", timeZone: "Europe/Amsterdam", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^AEX", "AEX"], ["^AMX", "AMX (mid caps)"]])),
      companies("netherlands"),
    ],
  },
  {
    slug: "sweden", name: "Sweden", label: "Sweden", type: "country", region: "europe", boardCountry: "SE", currency: "SEK", worldBank: "SWE",
    heading: "Sweden stock market today",
    seoTitle: "Sweden Stock Market Today: OMX Stockholm 30",
    lead: "The OMX Stockholm 30, the all-share index and major companies listed in Stockholm.",
    hours: { exchange: "Nasdaq Stockholm", city: "Stockholm", timeZone: "Europe/Stockholm", days: WEEKDAYS, sessions: [["09:00", "17:30"]] },
    groups: [
      indices(items([["^OMX", "OMX Stockholm 30"], ["^OMXSPI", "OMX Stockholm All-Share"]])),
      companies("sweden"),
    ],
  },
  {
    slug: "denmark", name: "Denmark", label: "Denmark", type: "country", region: "europe", boardCountry: "DK", currency: "DKK", worldBank: "DNK",
    heading: "Denmark stock market today",
    seoTitle: "Denmark Stock Market Today: OMX Copenhagen 25",
    lead: "The OMX Copenhagen 25 and major companies listed in Copenhagen.",
    hours: { exchange: "Nasdaq Copenhagen", city: "Copenhagen", timeZone: "Europe/Copenhagen", days: WEEKDAYS, sessions: [["09:00", "17:00"]] },
    groups: [
      indices(items([["^OMXC25", "OMX Copenhagen 25"]])),
      companies("denmark"),
    ],
  },
  {
    slug: "norway", name: "Norway", label: "Norway", type: "country", region: "europe", currency: "NOK", worldBank: "NOR",
    heading: "Norway stock market today",
    seoTitle: "Norway Stock Market Today: Oslo Børs Index",
    lead: "The Oslo Børs benchmark index, the OBX and major companies listed in Oslo.",
    hours: { exchange: "Oslo Børs", city: "Oslo", timeZone: "Europe/Oslo", days: WEEKDAYS, sessions: [["09:00", "16:30"]] },
    groups: [
      { ...indices(items([["OSEBX.OL", "Oslo Børs Benchmark (OSEBX)"], ["OBX.OL", "OBX"]])), note: "Both indices count dividends as reinvested." },
      companies("norway"),
    ],
  },
  {
    slug: "turkey", name: "Turkey", label: "Turkey", type: "country", region: "europe", boardCountry: "TR", currency: "TRY", worldBank: "TUR",
    heading: "Turkey stock market today",
    seoTitle: "Turkey Stock Market Today: BIST 100 Index",
    lead: "The BIST 100 and major companies listed in Istanbul. High inflation lifts share prices in lira, so read the rupee returns beside them.",
    hours: { exchange: "Borsa Istanbul", city: "Istanbul", timeZone: "Europe/Istanbul", days: WEEKDAYS, sessions: [["10:00", "18:00"]] },
    groups: [
      indices(items([["XU100.IS", "BIST 100"]])),
      companies("turkey"),
    ],
  },
  {
    slug: "brazil", name: "Brazil", label: "Brazil", type: "country", region: "americas", boardCountry: "BR", currency: "BRL", worldBank: "BRA",
    heading: "Brazil stock market today",
    seoTitle: "Brazil Stock Market Today: Ibovespa Index",
    lead: "The Ibovespa and major companies listed in São Paulo.",
    hours: { exchange: "B3", city: "São Paulo", timeZone: "America/Sao_Paulo", days: WEEKDAYS, sessions: [["10:00", "18:00"]], usSummer: [["10:00", "17:00"]] },
    groups: [
      indices(items([["^BVSP", "Ibovespa"]])),
      companies("brazil"),
    ],
  },
  {
    slug: "mexico", name: "Mexico", label: "Mexico", type: "country", region: "americas", boardCountry: "MX", currency: "MXN", worldBank: "MEX",
    heading: "Mexico stock market today",
    seoTitle: "Mexico Stock Market Today: S&P/BMV IPC Index",
    lead: "The S&P/BMV IPC and major companies listed in Mexico City.",
    hours: { exchange: "The Mexican Stock Exchange (BMV)", city: "Mexico City", timeZone: "America/Mexico_City", days: WEEKDAYS, sessions: [["08:30", "15:00"]], usSummer: [["07:30", "14:00"]] },
    groups: [
      indices(items([["^MXX", "S&P/BMV IPC"]])),
      companies("mexico"),
    ],
  },
  {
    slug: "indonesia", name: "Indonesia", label: "Indonesia", type: "country", region: "asia", boardCountry: "ID", currency: "IDR", worldBank: "IDN",
    heading: "Indonesia stock market today",
    seoTitle: "Indonesia Stock Market Today: IDX Composite Index",
    lead: "The IDX Composite and major companies listed in Jakarta.",
    hours: { exchange: "The Indonesia Stock Exchange (IDX)", city: "Jakarta", timeZone: "Asia/Jakarta", days: WEEKDAYS, sessions: [["09:00", "12:00"], ["13:30", "16:00"]], friday: [["09:00", "11:30"], ["14:00", "16:00"]] },
    groups: [
      indices(items([["^JKSE", "IDX Composite"]])),
      companies("indonesia"),
    ],
  },
  {
    slug: "malaysia", name: "Malaysia", label: "Malaysia", type: "country", region: "asia", boardCountry: "MY", currency: "MYR", worldBank: "MYS",
    heading: "Malaysia stock market today",
    seoTitle: "Malaysia Stock Market Today: FTSE Bursa KLCI Index",
    lead: "The FTSE Bursa Malaysia KLCI and major companies listed in Kuala Lumpur.",
    hours: { exchange: "Bursa Malaysia", city: "Kuala Lumpur", timeZone: "Asia/Kuala_Lumpur", days: WEEKDAYS, sessions: [["09:00", "12:30"], ["14:30", "17:00"]] },
    groups: [
      indices(items([["^KLSE", "FTSE Bursa Malaysia KLCI"]])),
      companies("malaysia"),
    ],
  },
  {
    slug: "thailand", name: "Thailand", label: "Thailand", type: "country", region: "asia", currency: "THB", worldBank: "THA",
    heading: "Thailand stock market today",
    seoTitle: "Thailand Stock Market Today: SET Index",
    lead: "The SET Index and major companies listed in Bangkok.",
    hours: { exchange: "The Stock Exchange of Thailand (SET)", city: "Bangkok", timeZone: "Asia/Bangkok", days: WEEKDAYS, sessions: [["10:00", "12:30"], ["14:00", "16:30"]] },
    groups: [
      { ...indices(items([["^SET.BK", "SET Index"], ["THD", "iShares MSCI Thailand ETF"]])), note: "The exchange index comes with the latest day only. The fund is listed in New York and tracks Thai shares in dollars." },
      companies("thailand"),
    ],
  },
  {
    slug: "new-zealand", name: "New Zealand", label: "New Zealand", type: "country", region: "asia", boardCountry: "NZ", currency: "NZD", worldBank: "NZL",
    heading: "New Zealand stock market today",
    seoTitle: "New Zealand Stock Market Today: NZX 50 Index",
    lead: "The NZX 50 and major companies listed on New Zealand's exchange.",
    hours: { exchange: "The New Zealand Exchange (NZX)", city: "Wellington", timeZone: "Pacific/Auckland", days: WEEKDAYS, sessions: [["10:00", "16:45"]] },
    groups: [
      { ...indices(items([["^NZ50", "S&P/NZX 50"]])), note: "The index counts dividends as reinvested." },
      companies("new-zealand"),
    ],
  },
  {
    slug: "israel", name: "Israel", label: "Israel", type: "country", region: "mea", boardCountry: "IL", currency: "ILS", worldBank: "ISR",
    heading: "Israel stock market today",
    seoTitle: "Israel Stock Market Today: TA-35 and TA-125 Index",
    lead: "The TA-35, the TA-125 and major companies listed in Tel Aviv.",
    hours: { exchange: "The Tel Aviv Stock Exchange", city: "Tel Aviv", timeZone: "Asia/Jerusalem", days: WEEKDAYS, sessions: [["10:00", "17:25"]], friday: [["10:00", "14:00"]] },
    groups: [
      indices(items([["TA35.TA", "TA-35"], ["^TA125.TA", "TA-125"]])),
      companies("israel"),
    ],
  },
  {
    slug: "south-africa", name: "South Africa", label: "South Africa", type: "country", region: "mea", boardCountry: "ZA", currency: "ZAR", worldBank: "ZAF",
    heading: "South Africa stock market today",
    seoTitle: "South Africa Stock Market Today: JSE All Share Index",
    lead: "The JSE All Share index and major companies listed in Johannesburg.",
    hours: { exchange: "The Johannesburg Stock Exchange (JSE)", city: "Johannesburg", timeZone: "Africa/Johannesburg", days: WEEKDAYS, sessions: [["09:00", "17:00"]] },
    groups: [
      indices(items([["^J203.JO", "JSE All Share"]])),
      companies("south-africa"),
    ],
  },
  {
    slug: "crypto", name: "crypto", label: "Crypto", type: "asset", region: "assets", everyDay: true,
    heading: "Crypto prices today",
    seoTitle: "Crypto Prices Today in INR: Bitcoin, Ethereum, Solana",
    lead: "Bitcoin, Ethereum and other widely traded coins in rupees or dollars, how they have moved, and how India taxes them.",
    groups: [
      { id: "coins", title: "Coins", note: "A selection of widely traded coins, not a ranking.", items: items([["BTC-USD", "Bitcoin"], ["ETH-USD", "Ethereum"], ["BNB-USD", "BNB"], ["SOL-USD", "Solana"], ["XRP-USD", "XRP"], ["DOGE-USD", "Dogecoin"], ["ADA-USD", "Cardano"], ["TRX-USD", "TRON"], ["AVAX-USD", "Avalanche"], ["LINK-USD", "Chainlink"], ["DOT-USD", "Polkadot"], ["LTC-USD", "Litecoin"], ["BCH-USD", "Bitcoin Cash"], ["XLM-USD", "Stellar"], ["HBAR-USD", "Hedera"], ["SHIB-USD", "Shiba Inu"]]) },
      { id: "stablecoins", title: "Stablecoins", note: "Meant to hold at one US dollar. A price away from it means the peg is under strain.", items: items([["USDT-USD", "Tether"], ["USDC-USD", "USD Coin"]]) },
    ],
  },
  {
    slug: "currencies", name: "currencies", label: "Currencies", type: "asset", region: "assets",
    heading: "Currency rates today",
    seoTitle: "Currency Rates Today: Dollar, Euro, Pound, Dirham to INR",
    lead: "What one unit of each major currency costs in rupees, the main world pairs and the dollar index.",
    groups: [
      { id: "rupee", title: "Against the rupee", note: "Rupees for one unit of the currency. A rise means the rupee weakened.", items: items([["INR=X", "US dollar"], ["EURINR=X", "Euro"], ["GBPINR=X", "British pound"], ["AEDINR=X", "UAE dirham"], ["SGDINR=X", "Singapore dollar"], ["AUDINR=X", "Australian dollar"], ["CADINR=X", "Canadian dollar"], ["CHFINR=X", "Swiss franc"], ["HKDINR=X", "Hong Kong dollar"], ["JPYINR=X", "Japanese yen"], ["KRWINR=X", "South Korean won"], ["TWDINR=X", "Taiwan dollar"], ["NZDINR=X", "New Zealand dollar"], ["MYRINR=X", "Malaysian ringgit"], ["THBINR=X", "Thai baht"], ["ZARINR=X", "South African rand"]], "rate") },
      { id: "pairs", title: "Major pairs", items: items([["EURUSD=X", "Euro / US dollar"], ["GBPUSD=X", "Pound / US dollar"], ["JPY=X", "US dollar / yen"], ["AUDUSD=X", "Australian dollar / US dollar"], ["CAD=X", "US dollar / Canadian dollar"], ["CHF=X", "US dollar / Swiss franc"], ["CNY=X", "US dollar / Chinese yuan"], ["NZDUSD=X", "New Zealand dollar / US dollar"], ["EURGBP=X", "Euro / pound"], ["EURJPY=X", "Euro / yen"], ["GBPJPY=X", "Pound / yen"]], "rate") },
      { id: "dollar", title: "The dollar", note: "The dollar against six currencies: the euro, yen, pound, Canadian dollar, Swedish krona and Swiss franc.", items: items([["DX-Y.NYB", "US Dollar Index (DXY)"]], "gauge") },
    ],
  },
  {
    slug: "commodities", name: "world commodities", label: "World commodities", type: "asset", region: "assets",
    heading: "World commodity prices today",
    seoTitle: "World Commodity Prices: Crude Oil, Gold, Silver, Copper",
    lead: "Front-month futures in New York and Chicago: energy, metals and farm goods, in US dollars.",
    groups: [
      { id: "energy", title: "Energy", items: perUnit([["BZ=F", "Brent crude", "barrel"], ["CL=F", "WTI crude", "barrel"], ["NG=F", "Natural gas", "mmBtu"], ["RB=F", "Petrol (RBOB)", "gallon"], ["HO=F", "Heating oil", "gallon"], ["TTF=F", "European natural gas", "MWh"]]) },
      { id: "metals", title: "Metals", items: perUnit([["GC=F", "Gold", "oz"], ["SI=F", "Silver", "oz"], ["PL=F", "Platinum", "oz"], ["PA=F", "Palladium", "oz"], ["HG=F", "Copper", "lb"], ["ALI=F", "Aluminium", "tonne"]]) },
      { id: "farm", title: "Farm goods", items: perUnit([["ZW=F", "Wheat", "bushel"], ["ZC=F", "Corn", "bushel"], ["ZS=F", "Soybean", "bushel"], ["SB=F", "Sugar", "lb"], ["KC=F", "Coffee", "lb"], ["CT=F", "Cotton", "lb"], ["ZL=F", "Soybean oil", "lb"], ["ZM=F", "Soybean meal", "short ton"], ["ZR=F", "Rice", "100 lb"], ["CC=F", "Cocoa", "tonne"], ["OJ=F", "Orange juice", "lb"], ["LE=F", "Live cattle", "lb"]]) },
    ],
  },
  {
    slug: "bonds", name: "US bonds", label: "US bonds", type: "asset", region: "assets",
    heading: "US Treasury yields today",
    seoTitle: "US Treasury Yields Today: 10-Year, 30-Year, Yield Curve",
    lead: "What the US government pays to borrow, from three months to thirty years, and how the curve has moved.",
    groups: [
      { id: "yields", title: "Treasury yields", note: "Changes are in percentage points. Bond prices fall when yields rise.", items: ([["^IRX", "13-week bill"], ["^FVX", "5-year note"], ["^TNX", "10-year note"], ["^TYX", "30-year bond"]] as [string, string][]).map(([symbol, name]) => ({ symbol, name, kind: "yield" as const })) },
    ],
  },
  {
    slug: "etfs", name: "ETFs listed in the US", label: "US-listed ETFs", type: "asset", region: "assets",
    heading: "US-listed ETFs in rupees",
    seoTitle: "US ETF Prices in Rupees: S&P 500, Nasdaq, Gold, India",
    lead: "Funds that trade like shares in New York: whole markets, single themes, bonds, gold and India itself, in dollars or rupees.",
    groups: [
      { id: "us-funds", title: "US shares", items: items([["SPY", "SPDR S&P 500 ETF"], ["VOO", "Vanguard S&P 500 ETF"], ["VTI", "Vanguard Total Stock Market ETF"], ["QQQ", "Invesco QQQ Trust"], ["DIA", "SPDR Dow Jones Industrial Average ETF"], ["IWM", "iShares Russell 2000 ETF"], ["SCHD", "Schwab US Dividend Equity ETF"], ["VYM", "Vanguard High Dividend Yield ETF"]]) },
      { id: "world-funds", title: "The world and its regions", items: items([["VT", "Vanguard Total World Stock ETF"], ["VEA", "Vanguard FTSE Developed Markets ETF"], ["VWO", "Vanguard FTSE Emerging Markets ETF"], ["EEM", "iShares MSCI Emerging Markets ETF"]]) },
      { id: "india-funds", title: "India, seen from New York", note: "Dollar funds that hold Indian shares. Their prices move while the Indian market is closed.", items: items([["INDA", "iShares MSCI India ETF"], ["INDY", "iShares India 50 ETF"], ["SMIN", "iShares MSCI India Small-Cap ETF"], ["EPI", "WisdomTree India Earnings Fund"], ["FLIN", "Franklin FTSE India ETF"]]) },
      { id: "theme-funds", title: "Themes", note: "The eleven S&P 500 sector funds are on the US page.", items: items([["SMH", "VanEck Semiconductor ETF"], ["VNQ", "Vanguard Real Estate ETF"], ["ICLN", "iShares Global Clean Energy ETF"], ["ARKK", "ARK Innovation ETF"]]) },
      { id: "bond-funds", title: "Bonds", note: "Prices leave out the interest a fund pays, which is most of a bond fund's return.", items: items([["BND", "Vanguard Total Bond Market ETF"], ["BIL", "SPDR Bloomberg 1-3 Month T-Bill ETF"], ["SHY", "iShares 1-3 Year Treasury Bond ETF"], ["IEF", "iShares 7-10 Year Treasury Bond ETF"], ["TLT", "iShares 20+ Year Treasury Bond ETF"], ["TIP", "iShares TIPS Bond ETF"], ["LQD", "iShares Investment Grade Corporate Bond ETF"], ["HYG", "iShares High Yield Corporate Bond ETF"], ["EMB", "iShares JP Morgan USD Emerging Markets Bond ETF"]]) },
      { id: "metal-funds", title: "Gold, silver and oil", items: items([["GLD", "SPDR Gold Shares"], ["IAU", "iShares Gold Trust"], ["SLV", "iShares Silver Trust"], ["GDX", "VanEck Gold Miners ETF"], ["USO", "United States Oil Fund"]]) },
      { id: "coin-funds", title: "Crypto", note: "Shown for information. We do not offer crypto or funds that hold it.", items: items([["IBIT", "iShares Bitcoin Trust"], ["FBTC", "Fidelity Wise Origin Bitcoin Fund"], ["ETHA", "iShares Ethereum Trust"]]) },
    ],
  },
];

const BY_SLUG = new Map(MARKETS.map((m) => [m.slug, m]));
export const marketBySlug = (slug: unknown): Market | null => (typeof slug === "string" ? BY_SLUG.get(slug) ?? null : null);

export const marketItems = (market: Market): MarketItem[] => market.groups.flatMap((g) => g.items);

const BY_SYMBOL = new Map(MARKETS.flatMap(marketItems).map((i) => [i.symbol, i]));
/** The listed instrument for a symbol, or null: the chart endpoint serves nothing else. */
export const catalogItem = (symbol: unknown): MarketItem | null => (typeof symbol === "string" ? BY_SYMBOL.get(symbol) ?? null : null);

/**
 * Where an instrument has its own page: the first market that lists it, so the
 * DAX and SAP belong to Germany and only what no country lists (the Euro Stoxx
 * 50) to Europe. One address per instrument however many pages show it.
 */
export type Instrument = { item: MarketItem; market: Market; slug: string };
const HOME_ORDER = [...MARKETS.filter((m) => m.slug !== "europe"), ...MARKETS.filter((m) => m.slug === "europe")];
const HOMES = new Map<string, Instrument>();
for (const market of HOME_ORDER) {
  for (const item of marketItems(market)) if (!HOMES.has(item.symbol) && !LATEST_ONLY.has(item.symbol)) HOMES.set(item.symbol, { item, market, slug: itemSlug(item.name) });
}
const BY_PATH = new Map([...HOMES.values()].map((i) => [`${i.market.slug}/${i.slug}`, i]));
export const INSTRUMENTS: Instrument[] = [...HOMES.values()];
/** Exchange-traded funds wherever they are listed here: this section's, the sector funds and the country funds. */
export const isFund = ({ item, market }: Instrument): boolean =>
  market.slug === "etfs" || FUND.test(item.name) || (market.groups.find((g) => g.id === "sectors")?.items.includes(item) ?? false);
export const instrumentOf = (symbol: string): Instrument | null => HOMES.get(symbol) ?? null;
export const instrumentAt = (market: string | undefined, slug: string | undefined): Instrument | null => BY_PATH.get(`${market}/${slug}`) ?? null;
export const instrumentPath = (symbol: string): string | null => {
  const home = HOMES.get(symbol);
  return home ? `/global-markets/${home.market.slug}/${home.slug}` : null;
};

/** The pages every country has beside its overview. No company may take one of these as its address. */
export const MARKET_TABS = ["stocks", "movers", "sectors", "results", "economy"] as const;
export type MarketTab = (typeof MARKET_TABS)[number];
/** The pages an asset class has beside its overview. A page of the site for each is in src/pages/world. */
export const ASSET_TABS: Record<string, readonly { slug: string; label: string }[]> = {
  commodities: [{ slug: "oil-supply", label: "Oil supply" }, { slug: "farm-supply", label: "World crops" }, { slug: "mining", label: "Mining" }, { slug: "positions", label: "Futures positions" }],
  currencies: [{ slug: "cross-rates", label: "Cross rates" }, { slug: "real-value", label: "Real value" }, { slug: "positions", label: "Futures positions" }],
  bonds: [{ slug: "world-yields", label: "World yields" }, { slug: "us-debt", label: "US debt" }],
  crypto: [{ slug: "bitcoin-network", label: "Bitcoin network" }, { slug: "holders", label: "Who holds it" }],
};
export const RESERVED_SLUGS: ReadonlySet<string> = new Set<string>([...MARKET_TABS, ...Object.values(ASSET_TABS).flatMap((tabs) => tabs.map((t) => t.slug)), ...INSTRUMENTS.map((i) => i.slug)]);

/** The page for a world-board country code ("US"), or null when it has none. */
export const marketForCountry = (country: string | undefined): Market | null =>
  (country && MARKETS.find((m) => m.boardCountry === country)) || null;

/** World Bank codes read for the economy tables. India is added by the sync, to compare with. */
export const WORLD_BANK_COUNTRIES: string[] = [...new Set(MARKETS.flatMap((m) => (m.worldBank ? [m.worldBank] : [])))];
/** The yearly figures each country page shows. */
export const COUNTRY_INDICATORS: { code: string; name: string }[] = [
  { code: "NY.GDP.MKTP.CD", name: "GDP (current US$)" },
  { code: "NY.GDP.MKTP.KD.ZG", name: "GDP growth (annual %)" },
  { code: "NY.GDP.PCAP.CD", name: "GDP per capita (current US$)" },
  { code: "FP.CPI.TOTL.ZG", name: "Inflation, consumer prices (annual %)" },
  { code: "SL.UEM.TOTL.ZS", name: "Unemployment, total (% of total labor force) (modeled ILO estimate)" },
  { code: "SP.POP.TOTL", name: "Population, total" },
  { code: "NE.EXP.GNFS.ZS", name: "Exports of goods and services (% of GDP)" },
  { code: "BN.CAB.XOKA.GD.ZS", name: "Current account balance (% of GDP)" },
];
