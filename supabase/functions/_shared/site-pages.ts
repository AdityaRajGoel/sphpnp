/**
 * The site's own pages, tools and guides, with the words people use for them. The search box
 * lists them and Ask AI links to them, so both read this one list. Pure: no I/O.
 * A test holds it to the menu, the routes and the guides.
 */
export type SitePage = { path: string; title: string; about: string; words: readonly string[] };

const page = (path: string, title: string, about: string, words = ""): SitePage =>
  ({ path, title, about, words: words.split(",").map((w) => w.trim()).filter(Boolean) });

export const SITE_PAGES: readonly SitePage[] = [
  page("/market-pulse", "Market Pulse", "Valuations, FII flows and deals", "market today, share market, how is the market"),
  page("/markets/top-gainers", "Market movers", "Gainers, losers, circuits, 52-week highs", "top gainers, gainers, top losers, losers, upper circuit, lower circuit, movers"),
  page("/markets/delivery", "Most active and delivery", "Top traded stocks and delivery %", "delivery percentage, most active, most traded"),
  page("/markets/borrowing", "Margin funding and share lending", "Stocks held with borrowed money, and shares lent out", "mtf, margin trading facility, margin funding, share lending, slb, slbm, stock lending, borrow shares, leverage"),
  page("/markets/activity", "Market activity", "Value traded on NSE by day, month and year, and total market value", "nse turnover, traded value, total market cap, market capitalisation of nse, trading volume, busiest day, number of trades"),
  page("/markets/industries", "Industries compared", "How 120 lines of business moved, from a day to a year", "industry performance, industry returns, best performing industry, sector performance, sector rotation, line of business"),
  page("/markets/returns-by-year", "Returns by year", "Shares, bonds, gold, silver, oil and bitcoin, year by year", "asset class returns, yearly returns, annual returns, calendar year returns, gold vs nifty, best performing asset"),
  page("/us-drug-approvals", "US drug approvals and recalls", "What the US regulator approved and what was recalled, by Indian drug maker", "usfda, us fda, fda approval, anda, drug recall, pharma, generic approval, class i recall"),
  page("/markets/gift-nifty", "GIFT Nifty", "Pre-market cue and pre-open prices", "gift nifty, sgx nifty, pre market, pre open"),
  page("/fii-dii-data", "FII and DII data", "Daily institutional buying and selling", "fii, dii, fpi, foreign investors, institutional flows"),
  page("/bulk-block-deals", "Bulk and block deals", "Large trades and who made them", "bulk deal, bulk deals, block deal, block deals"),
  page("/bulk-block-deals/investors", "Deal investors", "Clients ranked by bulk and block deal value", "big investors"),
  page("/daily", "Daily market record", "One trading day on one page, kept by date", "daily, daily report, market wrap, market today, closing report, yesterday"),
  page("/connections", "Company connections", "Who a company is linked to, step by step", "connections, company connections, linked companies, suppliers, customers, supply chain, group companies"),
  page("/credit-ratings", "Credit rating changes", "Ratings agencies raised, lowered, kept or withdrew", "credit rating, credit ratings, crisil, icra, care ratings, india ratings, rating upgrade, rating downgrade, aaa"),
  page("/insider-trades", "Insider trades", "What promoters, directors and staff bought and sold", "insider trades, insider trading, insider buying, promoter buying, promoter selling, director buying"),
  page("/large-holders", "Large holders", "Who crossed 5% of a company or moved by 2% or more", "large holders, large shareholders, substantial shareholders, sast, regulation 29, takeover code, 5% holders"),
  page("/calendar", "Market calendar", "Results, dividends, IPOs, data and holidays by day", "calendar, market calendar, events, ex date, ex dates, this week, week ahead"),
  page("/themes", "Themes", "Data centres, defence, railways, electronics, electric vehicles and more, step by step", "themes, stock themes, thematic, value chain, supply chain"),
  page("/themes/data-centres", "Data centre companies", "Who builds, powers, cools and wires data centres", "data centre, data centres, data center, data center stocks"),
  page("/themes/defence", "Defence companies", "Aircraft, ships, missiles, radars and parts", "defence, defence stocks, defense, warships, missiles"),
  page("/themes/railways", "Railway companies", "Track, wagons, signalling and freight", "railway, railways, railway stocks, wagons, kavach"),
  page("/themes/solar", "Solar power companies", "Cells, panels, plants and rooftops", "solar, solar stocks, solar power, solar panels"),
  page("/themes/power-grid", "Power grid companies", "Lines, towers, transformers, cables and meters", "power grid stocks, transmission stocks, transformers, smart meters"),
  page("/themes/electronics", "Electronics manufacturing companies", "Chips, circuit boards, contract manufacturing and appliances", "electronics stocks, semiconductor stocks, pcb, ems companies, contract manufacturing"),
  page("/themes/electric-vehicles", "Electric vehicle companies", "Vehicles, batteries, motors, chargers and materials", "ev stocks, electric vehicle stocks, lithium battery, ev charging"),
  page("/orders-and-deals", "Orders and deals", "New orders, acquisitions and plants, as announced", "orders, new orders, order wins, order book, acquisitions, mergers, contracts"),
  page("/directors", "Directors", "Who sits on which listed boards", "directors, board of directors, independent directors, chairman, chairperson"),
  page("/surveillance", "ASM and GSM list", "Stocks under exchange surveillance, by stage", "asm, gsm, surveillance"),
  page("/indices", "Indices", "Nifty and sector index levels, returns, P/E", "indices, sector index, nifty pe, sectoral indices"),
  page("/commodities", "Commodities", "MCX prices and ten-year research", "commodity, commodities, mcx, gold price, silver price, crude oil price, natural gas price"),
  page("/commodities/mandi-prices", "Mandi prices", "24 crops beside their support price", "mandi, msp, minimum support price, crop prices"),
  page("/markets/currency", "Currency futures", "USDINR, EURINR, GBPINR, JPYINR", "currency futures, currency derivatives"),
  page("/mutual-funds", "Mutual fund returns", "Every fund beside its category", "mutual fund, mutual funds, elss funds, fund returns, index funds"),
  page("/etfs", "ETFs", "Price against NAV, premium and discount", "etf, etfs, exchange traded fund"),
  page("/bonds", "Bonds", "Government, state, company and gold bonds", "bond, bonds, debentures, ncd, fixed income"),
  page("/bonds/government", "Government bonds", "Every listed government bond, with its yield", "government bond, government bonds, g sec, gsec, gilt"),
  page("/bonds/treasury-bills", "Treasury bills", "91, 182 and 364-day bills of the government", "treasury bill, treasury bills, t bill, t bills"),
  page("/bonds/state", "State bonds", "Loans of the state governments", "state bond, state bonds, state development loan, sdl"),
  page("/bonds/company", "Company bonds", "Bonds and debentures of companies", "corporate bond, corporate bonds, company bonds"),
  page("/bonds/gold", "Sovereign gold bonds", "Every series on NSE beside the price of gold", "sgb, sovereign gold bond, sovereign gold bonds, gold bond, gold bonds"),
  page("/reits", "REITs and InvITs", "Prices and payouts of listed trusts", "reit, reits, invit, invits, real estate investment trust, infrastructure investment trust, property trust"),
  page("/nps", "NPS", "Pension fund NAVs by tier and asset class", "nps, national pension system, pension fund, pension funds"),
  page("/screener", "Stock screener", "Filter stocks by key metrics", "screener, filter stocks"),
  page("/screens", "Stock screens", "Named lists by metric and disclosure", "screens, stock lists"),
  page("/compare", "Stock comparison", "Two stocks side by side", "compare stocks"),
  page("/52-week-tracker", "52-week tracker", "Near 52-week highs and lows", "52 week high, 52 week low, 52 week"),
  page("/fno", "F&O dashboard", "Option chain and OI analysis", "option chain, open interest, pcr, max pain, f and o ban, futures and options"),
  page("/markets/volatility", "F&O volatility", "How much each F&O stock swings", "volatility"),
  page("/ipo", "IPO tracker", "Dates, subscription and financials", "ipo, ipos, ipo subscription, ipo allotment"),
  page("/ipo-statistics", "IPO statistics", "A year of listings by month, demand and lead manager", "ipo statistics, ipo listing gains, ipo performance, lead managers, ipo returns"),
  page("/ipo-pipeline", "IPO pipeline", "Issues filed with SEBI", "drhp, upcoming ipos, ipo pipeline"),
  page("/unlisted-space", "Unlisted shares", "Pre-IPO and unlisted companies", "unlisted, unlisted shares, pre ipo"),
  page("/results-calendar", "Results calendar", "Results dates and corporate events", "results calendar, results date, earnings date, earnings calendar"),
  page("/before-results", "Before the results", "Premium, card spending and assets already out", "before results"),
  page("/economy", "Economy", "Growth, inflation, industry, jobs and RBI rates", "economy, indian economy"),
  page("/economy/calendar", "Economic calendar", "RBI, MoSPI, AMFI, NSDL dates and expiries", "economic calendar, expiry date, expiry dates, policy date"),
  page("/economy/rates", "RBI rates", "Repo rate, small savings and bank rates", "repo rate, repo, small savings, ppf rate, reverse repo, rbi rate"),
  page("/economy/inflation", "Inflation", "Retail and wholesale prices", "inflation, cpi, wpi"),
  page("/economy/growth", "Growth", "GDP by quarter and by sector", "gdp, growth rate"),
  page("/economy/industry", "Industry", "Factory output, power and fuel", "iip, industrial production"),
  page("/economy/government", "Government finances", "Tax collected, spending, interest and the fiscal deficit by month", "fiscal deficit, government budget, tax collection, gst collection, government spending, securities transaction tax"),
  page("/economy/jobs", "Jobs", "Unemployment and the labour force", "unemployment, jobs"),
  page("/economy/reserves", "Forex reserves", "The RBI's foreign exchange reserves by week", "forex reserves, foreign exchange reserves"),
  page("/updates", "Updates", "Exchange filings and regulator notices", "announcements, filings"),
  page("/regulatory-updates", "Regulatory updates", "RBI, SEBI and NSE notices", "sebi circular, rbi circular, circulars"),
  page("/reports", "Reports and downloads", "Bhavcopy, delivery and exchange data", "bhavcopy"),
  page("/global-markets", "Global markets", "Every market outside India, on one page", "global markets, world markets, us market, foreign stocks"),
  page("/global-markets/movers", "Global movers", "Rises, falls and most traded worldwide"),
  page("/global-markets/sectors", "World sectors", "Eleven sectors by size, return and P/E", "world sectors"),
  page("/global-markets/results", "Global results calendar", "Who reports in the next eight weeks", "us earnings"),
  page("/global-markets/economy", "World economies", "Growth, inflation and income, India beside 30", "world economy"),
  page("/global-markets/compare", "Compare countries", "Ten years of returns beside the Nifty 50", "compare countries"),
  page("/global-markets/screener", "Global screener", "Filter companies in 29 countries", "global screener"),
  page("/global-markets/compare-companies", "Compare companies", "Up to four side by side, in rupees"),
  page("/global-markets/moves-together", "How markets move together", "Shares, gold, oil, currencies and coins, in pairs", "correlation, correlations, correlation matrix, moves together"),
  page("/global-markets/indian-shares-abroad", "Indian shares abroad", "The price in New York beside the price here", "adr, adrs, indian adr, ads premium, adr premium, infosys adr, hdfc bank adr"),
  page("/global-markets/investors", "Large investors", "What Berkshire and 17 others hold", "berkshire, warren buffett, buffett, 13f"),
  page("/global-markets/invest", "Invest from India", "Accounts, charges and the rules", "invest abroad, lrs, foreign shares, buy us stocks, us stocks from india"),
  page("/global-markets/currencies", "Currency converter", "Live rates for 40 currencies", "currency converter, exchange rate, dollar rate, forex"),
  page("/global-markets/commodities", "World commodities", "Oil, gold and wheat in dollars and rupees"),
  page("/global-markets/crypto", "Crypto", "Coin prices in rupees, returns and Indian tax", "crypto, cryptocurrency, crypto tax"),
  page("/global-markets/etfs", "US-listed ETFs", "S&P 500, Nasdaq, gold and India funds", "us etf, us etfs, s p 500 etf, nasdaq etf, foreign etf, world etf"),
  page("/global-markets/bonds", "US bonds", "Treasury yields and the yield curve", "us treasury, yield curve, us bond yield"),
  page("/brokerage-calculator", "Brokerage calculator", "Charges and net P&L on a trade", "brokerage, stt, charges on a trade"),
  page("/margin-calculator", "Margin calculator", "SPAN margin for F&O and MCX", "span margin, margin required, margin calculator"),
  page("/sip-calculator", "SIP calculator", "What a monthly SIP can grow to", "sip, sip calculator"),
  page("/lumpsum-calculator", "Lumpsum calculator", "What one investment can grow to", "lumpsum"),
  page("/past-value-calculator", "Past value calculator", "What money put in years ago became, in rupees", "past value, past returns, what if i had invested, historical returns, returns calculator, nifty returns, gold returns, sip returns"),
  page("/step-up-sip-calculator", "Step-up SIP calculator", "A SIP that rises every year", "step up sip"),
  page("/swp-calculator", "SWP calculator", "A monthly withdrawal from an investment", "swp, withdrawal plan"),
  page("/cagr-calculator", "CAGR calculator", "Yearly growth between two values", "cagr"),
  page("/xirr-calculator", "XIRR calculator", "Return on money put in at different dates", "xirr"),
  page("/stock-average-calculator", "Stock average calculator", "Average price over several purchases", "average price"),
  page("/option-value-calculator", "Option value calculator", "Black-Scholes value and Greeks", "option greeks, black scholes, implied volatility"),
  page("/capital-gains-tax-calculator", "Capital gains tax calculator", "Tax on selling shares and equity funds", "capital gains, capital gains tax, stcg, ltcg, tax on shares"),
  page("/income-tax-calculator", "Income tax calculator", "Old and new regime, FY 2026-27", "income tax, tax slab, tax slabs, new regime, old regime"),
  page("/tax-saving-investments", "Tax-saving investments", "ELSS, PPF, NPS compared, and the tax each saves", "80c, elss, save tax, tax saving"),
  page("/tax-loss-harvesting-calculator", "Tax-loss harvesting", "Tax saved by booking losses this year", "tax loss harvesting"),
  page("/calculators", "All calculators", "XIRR, CAGR, SWP, option value and more", "calculators"),
  page("/watchlist", "My watchlist", "Stocks you are following", "watchlist"),
  page("/portfolio", "My portfolio", "Track your holdings", "portfolio"),
  page("/holidays", "Holiday calendar", "NSE, BSE and MCX holidays", "holiday, holidays, market closed, trading holiday"),
  page("/services", "Services", "Equity, futures, options and commodities"),
  page("/products", "FDs, bonds and insurance", "Fixed deposits, bonds and insurance", "fixed deposit, fd, insurance"),
  page("/open-account", "Open an account", "Trading and demat account enquiry", "open an account, open account, account opening, open a demat account"),
  page("/pricing", "Pricing and charges", "Brokerage and account charges", "your charges, account charges, amc charges, dp charges"),
  page("/depository-services", "Depository services", "How demat accounts work", "depository, cdsl, nsdl"),
  page("/fund-transfer", "Fund transfer", "Add money to your trading account", "add money, payin, pay in"),
  page("/downloads", "Forms and downloads", "KYC, demat and account forms", "kyc form, forms"),
  page("/apps", "Trading apps", "Apps for your trading account", "trading app, trading apps"),
  page("/learn", "Learning Center", "Guides, news and live TV", "learn, live tv, market news"),
  page("/learn/glossary", "Glossary", "Market words in plain language", "glossary, meaning of"),
  page("/help", "Help and docs", "How to use the site's tools", "help, how to use"),
  page("/about", "About us", "Who we are and how we work", "about rajat finance, who are you"),
  page("/team", "Our team", "The people at our Panipat office", "team"),
  page("/careers", "Careers", "Work with us", "careers"),
  page("/investor-corner", "Investor corner", "SEBI disclosures and grievances", "complaint, grievance, scores, investor charter"),
  page("/contact", "Contact us", "Call, email or message us", "contact, phone number, office address, email"),
  page("/learn/demat-account", "What is a demat account?", "Guide", "demat, demat account"),
  page("/learn/pe-ratio", "P/E ratio explained", "Guide", "pe ratio, p e, price to earnings"),
  page("/learn/sip-vs-lumpsum", "SIP or lumpsum", "Guide", "sip vs lumpsum, sip or lumpsum"),
  page("/learn/power-of-compounding", "The power of compounding", "Guide", "compounding"),
  page("/learn/mutual-funds-guide", "Mutual funds explained", "Guide", "types of mutual funds, how to invest in mutual funds"),
  page("/learn/ipo-guide", "IPO guide for beginners", "Guide", "how does ipo allotment work, how to apply for an ipo, red herring prospectus, lot size"),
  page("/learn/full-service-vs-discount-broker", "Full-service or discount broker", "Guide", "discount broker, full service broker"),
  page("/learn/tax-on-share-market-income", "Tax on share market income", "Guide", "tax on dividend, tax on f and o, f and o income, tax on intraday"),
  page("/learn/how-to-buy-unlisted-shares", "How to buy unlisted shares", "Guide", "buy unlisted shares"),
  page("/learn/fno-basics", "F&O basics", "Guide", "what are futures, what are options, call option, put option"),
  page("/learn/margin-trading-facility-mtf", "What is MTF?", "Guide", "mtf, margin trading facility"),
  page("/learn/closing-auction-session-cas", "Closing auction session", "Guide", "closing auction, closing price"),
  page("/learn/pre-open-auction-session-2026", "Pre-open session changes", "Guide", "pre open session"),
  page("/learn/figures-before-quarterly-results", "What you can know before the results", "Guide"),
  page("/learn/how-to-read-quarterly-results", "How to read quarterly results", "Guide", "read quarterly results"),
  page("/learn/asm-and-gsm-stages", "What ASM and GSM stages mean", "Guide", "asm stage, gsm stage"),
  page("/learn/invest-in-foreign-shares-from-india", "How to buy foreign shares from India", "Guide", "tcs on foreign, tax on foreign shares"),
];

const plain = (text: string): string => text.toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const INDEX = SITE_PAGES.map((p, order) => ({ page: p, order, title: plain(p.title), phrases: p.words.map(plain), all: plain([p.title, p.about, ...p.words].join(" ")).split(" ") }));

/** The pages that fit what is typed in the search box, best first. */
export function findPages(typed: string, limit = 5): SitePage[] {
  const query = plain(typed);
  if (query.length < 2) return [];
  const words = query.split(" ");
  return INDEX
    .map((p) => ({ ...p, rank: p.title === query || p.phrases.includes(query) ? 0 : p.title.startsWith(query) ? 1 : p.phrases.some((w) => w.startsWith(query)) ? 2 : words.every((w) => p.all.some((x) => x.startsWith(w))) ? 3 : 9 }))
    .filter((p) => p.rank < 9)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((p) => p.page);
}

/** The pages that hold what a question is about: those whose words it uses, the most exact words first. */
export function pagesForQuestion(question: string, limit = 2): SitePage[] {
  const text = ` ${plain(question)} `;
  return INDEX
    .map((p) => ({ ...p, hit: Math.max(0, ...p.phrases.filter((w) => text.includes(` ${w} `)).map((w) => w.length)) }))
    .filter((p) => p.hit > 0)
    .sort((a, b) => b.hit - a.hit || a.order - b.order)
    .slice(0, limit)
    .map((p) => p.page);
}
