/**
 * The markets on /global-markets/<slug>: what each page lists, when its exchange
 * trades and which World Bank country it reads. One list for the page, the
 * switcher and fetch-market, so the function never quotes a symbol the
 * site does not show.
 *
 * Every symbol answered from the VPS on 27 Dec 2026. The Dubai, Abu Dhabi and
 * Saudi indices come with the latest day only, so those pages also carry a
 * country fund that has a history to chart.
 *
 * Trading hours are the regular session in the exchange's own time, checked
 * 27 Dec 2026; extended sessions (New York, Seoul) are left out.
 */

/**
 * What a row's figure is: a price in money unless said otherwise.
 *   index  points, so it has rupee returns but no rupee price
 *   gauge  a level such as the VIX, with no currency view at all
 *   yield  percent, so its changes are points, never a percentage of a percentage
 *   rate   an exchange rate
 */
export type ItemKind = "price" | "index" | "gauge" | "yield" | "rate";
export type MarketItem = { symbol: string; name: string; kind?: ItemKind; currency?: string; /** What the price buys: "barrel". */ unit?: string };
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
  { id: "assets", label: "Currencies, commodities, bonds" },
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
  groups: MarketGroup[];
};

const items = (rows: [string, string][], kind?: ItemKind): MarketItem[] => rows.map(([symbol, name]) => ({ symbol, name, ...(kind ? { kind } : {}) }));
const perUnit = (rows: [string, string, string][]): MarketItem[] => rows.map(([symbol, name, unit]) => ({ symbol, name, unit }));
/** Funds sit among the indices but are priced in money. */
const FUND = /\bETF\b/;
const indices = (rows: MarketItem[]): MarketGroup => ({
  id: "indices", title: "Indices", items: rows.map((r) => (r.kind || FUND.test(r.name) ? r : { ...r, kind: "index" })),
});
const companies = (rows: [string, string][]): MarketGroup => ({
  id: "companies", title: "Major companies", note: "A selection of large listed companies, not a ranking.", items: items(rows),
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
      companies([["AAPL", "Apple"], ["MSFT", "Microsoft"], ["NVDA", "NVIDIA"], ["GOOGL", "Alphabet (Google)"], ["AMZN", "Amazon"], ["META", "Meta Platforms"], ["AVGO", "Broadcom"], ["TSLA", "Tesla"], ["BRK-B", "Berkshire Hathaway B"], ["JPM", "JPMorgan Chase"], ["LLY", "Eli Lilly"], ["WMT", "Walmart"]]),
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
      companies([["AZN.L", "AstraZeneca"], ["HSBA.L", "HSBC"], ["SHEL.L", "Shell"], ["ULVR.L", "Unilever"], ["RIO.L", "Rio Tinto"], ["RR.L", "Rolls-Royce"], ["BP.L", "BP"], ["GSK.L", "GSK"], ["REL.L", "RELX"], ["BARC.L", "Barclays"]]),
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
      companies([["EMIRATESNBD.AE", "Emirates NBD"], ["EMAAR.AE", "Emaar Properties"], ["DEWA.AE", "DEWA"], ["DIB.AE", "Dubai Islamic Bank"]]),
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
      companies([["2222.SR", "Saudi Aramco"], ["1120.SR", "Al Rajhi Bank"], ["1180.SR", "Saudi National Bank"], ["7010.SR", "stc (Saudi Telecom)"], ["2010.SR", "SABIC"], ["1211.SR", "Ma'aden"], ["2082.SR", "ACWA Power"]]),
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
      companies([["D05.SI", "DBS"], ["O39.SI", "OCBC Bank"], ["U11.SI", "UOB"], ["Z74.SI", "Singtel"], ["S68.SI", "Singapore Exchange"], ["C6L.SI", "Singapore Airlines"], ["BN4.SI", "Keppel"], ["F34.SI", "Wilmar International"]]),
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
      companies([["7203.T", "Toyota Motor"], ["8306.T", "Mitsubishi UFJ Financial"], ["6758.T", "Sony Group"], ["9984.T", "SoftBank Group"], ["9983.T", "Fast Retailing (Uniqlo)"], ["8035.T", "Tokyo Electron"], ["6861.T", "Keyence"], ["7974.T", "Nintendo"]]),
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
      companies([["0700.HK", "Tencent"], ["9988.HK", "Alibaba"], ["0939.HK", "China Construction Bank"], ["0005.HK", "HSBC"], ["1299.HK", "AIA"], ["1810.HK", "Xiaomi"], ["3690.HK", "Meituan"], ["0388.HK", "HKEX"]]),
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
      companies([["600519.SS", "Kweichow Moutai"], ["601398.SS", "ICBC"], ["601288.SS", "Agricultural Bank of China"], ["601857.SS", "PetroChina"], ["300750.SZ", "CATL"], ["002594.SZ", "BYD"], ["600036.SS", "China Merchants Bank"]]),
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
      companies([["005930.KS", "Samsung Electronics"], ["000660.KS", "SK hynix"], ["373220.KS", "LG Energy Solution"], ["207940.KS", "Samsung Biologics"], ["005380.KS", "Hyundai Motor"], ["035420.KS", "NAVER"]]),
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
      companies([["2330.TW", "TSMC"], ["2317.TW", "Hon Hai (Foxconn)"], ["2454.TW", "MediaTek"], ["2308.TW", "Delta Electronics"], ["2412.TW", "Chunghwa Telecom"], ["2881.TW", "Fubon Financial"]]),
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
      companies([["CBA.AX", "Commonwealth Bank"], ["BHP.AX", "BHP"], ["CSL.AX", "CSL"], ["NAB.AX", "National Australia Bank"], ["WBC.AX", "Westpac"], ["ANZ.AX", "ANZ"], ["MQG.AX", "Macquarie"], ["WES.AX", "Wesfarmers"]]),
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
      companies([["RY.TO", "Royal Bank of Canada"], ["TD.TO", "Toronto-Dominion Bank"], ["SHOP.TO", "Shopify"], ["ENB.TO", "Enbridge"], ["BN.TO", "Brookfield"], ["BMO.TO", "Bank of Montreal"], ["CNR.TO", "Canadian National Railway"], ["CNQ.TO", "Canadian Natural Resources"]]),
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
      companies([["SAP.DE", "SAP"], ["SIE.DE", "Siemens"], ["ALV.DE", "Allianz"], ["DTE.DE", "Deutsche Telekom"], ["IFX.DE", "Infineon"], ["MBG.DE", "Mercedes-Benz"], ["BMW.DE", "BMW"], ["BAS.DE", "BASF"]]),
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
      companies([["MC.PA", "LVMH"], ["OR.PA", "L'Oréal"], ["RMS.PA", "Hermès"], ["TTE.PA", "TotalEnergies"], ["SAN.PA", "Sanofi"], ["AIR.PA", "Airbus"], ["SU.PA", "Schneider Electric"], ["BNP.PA", "BNP Paribas"]]),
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
      companies([["ASML.AS", "ASML (Netherlands)"], ["SAP.DE", "SAP (Germany)"], ["MC.PA", "LVMH (France)"], ["NOVO-B.CO", "Novo Nordisk (Denmark)"], ["NESN.SW", "Nestlé (Switzerland)"], ["NOVN.SW", "Novartis (Switzerland)"], ["ITX.MC", "Inditex (Spain)"], ["ENEL.MI", "Enel (Italy)"], ["ABI.BR", "AB InBev (Belgium)"]]),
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
      companies([["NESN.SW", "Nestlé"], ["NOVN.SW", "Novartis"], ["RO.SW", "Roche"], ["UBSG.SW", "UBS"], ["ZURN.SW", "Zurich Insurance"], ["ABBN.SW", "ABB"], ["CFR.SW", "Richemont"], ["LONN.SW", "Lonza"]]),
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
      companies([["UCG.MI", "UniCredit"], ["ISP.MI", "Intesa Sanpaolo"], ["ENEL.MI", "Enel"], ["ENI.MI", "Eni"], ["RACE.MI", "Ferrari"], ["G.MI", "Generali"], ["LDO.MI", "Leonardo"], ["STLAM.MI", "Stellantis"]]),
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
      companies([["ITX.MC", "Inditex (Zara)"], ["SAN.MC", "Banco Santander"], ["IBE.MC", "Iberdrola"], ["BBVA.MC", "BBVA"], ["CABK.MC", "CaixaBank"], ["FER.MC", "Ferrovial"], ["AMS.MC", "Amadeus"], ["TEF.MC", "Telefónica"]]),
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
      companies([["ASML.AS", "ASML"], ["INGA.AS", "ING"], ["PRX.AS", "Prosus"], ["ADYEN.AS", "Adyen"], ["AD.AS", "Ahold Delhaize"], ["HEIA.AS", "Heineken"], ["PHIA.AS", "Philips"], ["WKL.AS", "Wolters Kluwer"]]),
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
      companies([["INVE-B.ST", "Investor AB"], ["ATCO-A.ST", "Atlas Copco"], ["VOLV-B.ST", "Volvo"], ["ASSA-B.ST", "Assa Abloy"], ["SAND.ST", "Sandvik"], ["SEB-A.ST", "SEB"], ["ERIC-B.ST", "Ericsson"], ["HM-B.ST", "H&M"]]),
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
      companies([["NOVO-B.CO", "Novo Nordisk"], ["DSV.CO", "DSV"], ["MAERSK-B.CO", "Maersk"], ["DANSKE.CO", "Danske Bank"], ["VWS.CO", "Vestas"], ["CARL-B.CO", "Carlsberg"]]),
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
      companies([["EQNR.OL", "Equinor"], ["DNB.OL", "DNB Bank"], ["NHY.OL", "Norsk Hydro"], ["TEL.OL", "Telenor"], ["MOWI.OL", "Mowi"]]),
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
      companies([["THYAO.IS", "Turkish Airlines"], ["GARAN.IS", "Garanti BBVA"], ["KCHOL.IS", "Koç Holding"], ["ASELS.IS", "Aselsan"], ["TUPRS.IS", "Tüpraş"], ["AKBNK.IS", "Akbank"], ["BIMAS.IS", "BİM"]]),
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
      companies([["PETR4.SA", "Petrobras"], ["VALE3.SA", "Vale"], ["ITUB4.SA", "Itaú Unibanco"], ["BBAS3.SA", "Banco do Brasil"], ["BBDC4.SA", "Bradesco"], ["WEGE3.SA", "WEG"], ["ABEV3.SA", "Ambev"], ["B3SA3.SA", "B3"]]),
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
      companies([["WALMEX.MX", "Walmart de México"], ["AMXB.MX", "América Móvil"], ["GMEXICOB.MX", "Grupo México"], ["GFNORTEO.MX", "Banorte"], ["FEMSAUBD.MX", "FEMSA"], ["CEMEXCPO.MX", "Cemex"]]),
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
      companies([["BBCA.JK", "Bank Central Asia"], ["BBRI.JK", "Bank Rakyat Indonesia"], ["BMRI.JK", "Bank Mandiri"], ["TLKM.JK", "Telkom Indonesia"], ["ASII.JK", "Astra International"], ["BYAN.JK", "Bayan Resources"]]),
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
      companies([["1155.KL", "Maybank"], ["1295.KL", "Public Bank"], ["1023.KL", "CIMB"], ["5347.KL", "Tenaga Nasional"], ["5819.KL", "Hong Leong Bank"], ["5183.KL", "Petronas Chemicals"]]),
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
      companies([["DELTA.BK", "Delta Electronics Thailand"], ["PTT.BK", "PTT"], ["ADVANC.BK", "Advanced Info Service"], ["AOT.BK", "Airports of Thailand"], ["SCB.BK", "SCB X"], ["CPALL.BK", "CP All"]]),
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
      companies([["FPH.NZ", "Fisher & Paykel Healthcare"], ["AIA.NZ", "Auckland Airport"], ["MEL.NZ", "Meridian Energy"], ["IFT.NZ", "Infratil"], ["SPK.NZ", "Spark"]]),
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
      companies([["TEVA.TA", "Teva Pharmaceutical"], ["LUMI.TA", "Bank Leumi"], ["POLI.TA", "Bank Hapoalim"], ["ESLT.TA", "Elbit Systems"], ["NICE.TA", "NICE"], ["ICL.TA", "ICL Group"]]),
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
      companies([["NPN.JO", "Naspers"], ["CPI.JO", "Capitec"], ["FSR.JO", "FirstRand"], ["SBK.JO", "Standard Bank"], ["AGL.JO", "Anglo American"], ["MTN.JO", "MTN"], ["SOL.JO", "Sasol"]]),
    ],
  },
  {
    slug: "currencies", name: "currencies", label: "Currencies", type: "asset", region: "assets",
    heading: "Currency rates today",
    seoTitle: "Currency Rates Today: Dollar, Euro, Pound, Dirham to INR",
    lead: "What one unit of each major currency costs in rupees, the main world pairs and the dollar index.",
    groups: [
      { id: "rupee", title: "Against the rupee", note: "Rupees for one unit of the currency. A rise means the rupee weakened.", items: items([["INR=X", "US dollar"], ["EURINR=X", "Euro"], ["GBPINR=X", "British pound"], ["AEDINR=X", "UAE dirham"], ["SGDINR=X", "Singapore dollar"], ["AUDINR=X", "Australian dollar"], ["CADINR=X", "Canadian dollar"], ["CHFINR=X", "Swiss franc"], ["HKDINR=X", "Hong Kong dollar"], ["JPYINR=X", "Japanese yen"], ["KRWINR=X", "South Korean won"], ["TWDINR=X", "Taiwan dollar"]], "rate") },
      { id: "pairs", title: "Major pairs", items: items([["EURUSD=X", "Euro / US dollar"], ["GBPUSD=X", "Pound / US dollar"], ["JPY=X", "US dollar / yen"], ["AUDUSD=X", "Australian dollar / US dollar"], ["CAD=X", "US dollar / Canadian dollar"], ["CHF=X", "US dollar / Swiss franc"], ["CNY=X", "US dollar / Chinese yuan"]], "rate") },
      { id: "dollar", title: "The dollar", note: "The dollar against six currencies: the euro, yen, pound, Canadian dollar, Swedish krona and Swiss franc.", items: items([["DX-Y.NYB", "US Dollar Index (DXY)"]], "gauge") },
    ],
  },
  {
    slug: "commodities", name: "world commodities", label: "World commodities", type: "asset", region: "assets",
    heading: "World commodity prices today",
    seoTitle: "World Commodity Prices: Crude Oil, Gold, Silver, Copper",
    lead: "Front-month futures in New York and Chicago: energy, metals and farm goods, in US dollars.",
    groups: [
      { id: "energy", title: "Energy", items: perUnit([["BZ=F", "Brent crude", "barrel"], ["CL=F", "WTI crude", "barrel"], ["NG=F", "Natural gas", "mmBtu"], ["RB=F", "Petrol (RBOB)", "gallon"], ["HO=F", "Heating oil", "gallon"]]) },
      { id: "metals", title: "Metals", items: perUnit([["GC=F", "Gold", "oz"], ["SI=F", "Silver", "oz"], ["PL=F", "Platinum", "oz"], ["PA=F", "Palladium", "oz"], ["HG=F", "Copper", "lb"], ["ALI=F", "Aluminium", "tonne"]]) },
      { id: "farm", title: "Farm goods", items: perUnit([["ZW=F", "Wheat", "bushel"], ["ZC=F", "Corn", "bushel"], ["ZS=F", "Soybean", "bushel"], ["SB=F", "Sugar", "lb"], ["KC=F", "Coffee", "lb"], ["CT=F", "Cotton", "lb"]]) },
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
];

const BY_SLUG = new Map(MARKETS.map((m) => [m.slug, m]));
export const marketBySlug = (slug: unknown): Market | null => (typeof slug === "string" ? BY_SLUG.get(slug) ?? null : null);

export const marketItems = (market: Market): MarketItem[] => market.groups.flatMap((g) => g.items);

const BY_SYMBOL = new Map(MARKETS.flatMap(marketItems).map((i) => [i.symbol, i]));
/** The listed instrument for a symbol, or null: the chart endpoint serves nothing else. */
export const catalogItem = (symbol: unknown): MarketItem | null => (typeof symbol === "string" ? BY_SYMBOL.get(symbol) ?? null : null);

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
];
