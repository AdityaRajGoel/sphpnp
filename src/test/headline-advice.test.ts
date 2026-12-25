import { describe, it, expect } from "vitest";
import { isAdviceHeadline } from "../../supabase/functions/_shared/headline-advice";
import { rssItems } from "../../supabase/functions/_shared/google-news";

// Every headline here was stored for a stock, IPO or unlisted page in December 2026.
describe("isAdviceHeadline", () => {
  it.each([
    "Sunteck Realty Ltd Upgraded to Hold by MarketsMOJO on Technical Improvements",
    "Ola Electric Mobility Ltd is Rated Strong Sell",
    "10 Stocks to Buy Today, 23 Dec 2026: HAL, Data Patterns, Astra",
    "RVNL Share Price Target 2027 to 2030: Rs 245 by 2030",
    "ITC Hotels shares up 45% from 52-week low; Nomura hikes target price by 17% on valuation comfort, expansion plan",
    "GAIL (India): BUY",
    "Buy, Sell Or Hold: NHPC, Tata Steel, IDFC First Bank — Ask Profit",
    "Veritas Finance shares list at 7% discount on BSE, NSE — should you buy, sell or hold?",
    "JSW Infrastructure Completes ₹7,503 Crore QIP; HSBC Maintains Hold at ₹290",
    "Indraprastha Gas Q2FY27 Results: Nomura cuts TP to ₹140 on margin miss",
    "Buy R R Kabel Ltd For Target Rs.2,280 by Motilal Oswal Financial Services Ltd",
    "HDB Financial Services (NSEI:HDBFS) Stock Forecast & Analyst Predictions",
    "Brokerage calls for December 23: Macquarie on City Union Bank and L&T, Citi on Dr Reddy's",
    "Motilal Oswal rates Rentomojo buy, sets ₹750 share target",
    "Buy Karur Vysya Bank; target of Rs 420: Emkay Global Financial",
    "Kaynes Tech, Dixon, Amber, Avalon, Cyient DLM, Data Patterns shares: Outlook, target prices",
    "Macquarie keeps Outperform on CG Power with ₹1,040 target, semiconductor ramp seen in FY29-30",
    "JPMorgan raises Indegene target to ₹750 after Sisua deal and higher organic growth view",
    "Hindustan Aeronautics - Religare picks HAL among 10 names for its 2027 portfolio. Do you own any?",
    "Buy L&T, Bharat Forge; sell SBI Life, Avenue Supermarts, says Mitessh Thakkar",
    "Broker’s Call: Syrma SGS Technology (Buy)",
    "HEG, Graphite India shares may rally up to 49% on improving graphite electrode outlook, Emkay says",
    "LIC Housing Finance Ltd Valuation Shifts to Very Attractive Amid Market Pressure",
    "Lumino Industries IPO Lists 34% Higher: Book Listing Gains Or Hold For Long-Term Returns?",
    "TCS (NSEI:TCS) Stock Looks Undervalued On Its 27% Three Year Fall",
  ])("drops a call: %s", (title) => expect(isAdviceHeadline(title)).toBe(true));

  it.each([
    "Nazara Tech promoters sell 2.42% stake following sales by founder and chairman",
    "Chalet Hotels Board Approves Proposal to Buy Six Senses Vana for Rs.4,785 Million",
    "Oberoi Realty stock: Firm to buy out two venture partners",
    "Muthoot Microfin AUM grows 18% to ₹14,457 crore; CRISIL upgrades rating",
    "Firstsource Solutions FSL Credit Rating Upgraded to CARE AA-",
    "Aditya Birla Real Estate Targets Rs. 15 bn Office Rental Income",
    "Supriya Lifescience Approves ₹850 Million Open-Market Buyback",
    "BofA Securities buys Rs 236 crore stake in APL Apollo Tubes via bulk deal",
    "India Cements Ltd Falls to 52-Week Low of Rs 285.1 as Sell-Off Deepens",
    "Zydus Lifesciences Q1FY27 revenue up 22% to ₹80.2 billion; margins hold at 24.1%",
    "RBL Bank (NSE:RBLBANK) Holds One-on-One Meeting with BofA Securities",
    "InCred Holdings IPO Day 2: Subscription Status, Timeline & Key Issue Details",
    "Johnsoncab Electricals to host virtual analyst call on December 16, 2026",
    "Page Industries stock targets women's innerwear growth",
    "HFCL raises FY27 growth target to 40%, outlines ₹640 crore capex",
    "Timex Group Q2 net profit up 56% YoY to ₹471 crore; targets 20% EBITDA",
    "UBS picks up 1.2% stake in Paras Defence through a block deal",
    "Chennai Petroleum Corporation - Coal India and Infosys among 5 stocks with highest dividend yield. Do you own any?",
    "Bank of India among 3 Nifty 500 stocks that closed below VWAP",
    "Rallis India Ltd Declines 1.34% Amidst Prolonged Downtrend and Valuation Shift",
    "BookMyShow valuation: KKR round at 32x profit, live events 41% of revenue",
    "Buoyed by blockbuster IPO, ESDS bets on AI chip rentals for $5 billion revenue scope in 5 years",
    "Board initiates process to sell cement unit to reduce debt",
    "RBI maintains repo rate at 5.25%, to hold liquidity auctions",
  ])("keeps the news: %s", (title) => expect(isAdviceHeadline(title)).toBe(false));

  it("is applied where every Google News headline enters", () => {
    const item = (title: string) =>
      `<item><title>${title} - Mint</title><link>https://news.google.com/a</link><pubDate>Wed, 23 Dec 2026 06:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item>`;
    expect(rssItems(item("GAIL (India): BUY") + item("GAIL wins Rs 900 crore pipeline contract")).map((i) => i.title)).toEqual(["GAIL wins Rs 900 crore pipeline contract"]);
  });
});
