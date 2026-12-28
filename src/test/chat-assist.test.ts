import { describe, it, expect, vi } from "vitest";
import { segmentByKey, type SegmentKey } from "@/lib/brokerage";
import { TAX_RULES, pctLabel } from "@/lib/tax-rules";
import {
  CHAT_SYSTEM_PROMPT, OFF_TOPIC_MARKER, SCOPE_REMINDER, MAX_HISTORY_CHARS, MAX_HISTORY_TURNS, MAX_MESSAGE_CHARS, buildAssistantPrompt, cleanRoute,
  fetchNewsSources, formatAssistantContext, groundingSources, headlinesBlock, insertBeforeQuestion, needsWebSearch,
  newsQuery, newsSearchUrl, offTopicReply, parseNewsSources, parseWebPreference, shouldUseWeb, symbolFromRoute, trimHistory, trimMessage,
  type AssistantData,
} from "../../supabase/functions/_shared/chat-assist";

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>Nifty ends higher as banks lead - Reuters</title><link>https://news.google.com/rss/articles/AAA</link><pubDate>Thu, 10 Dec 2026 10:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item>
<item><title>RBI holds repo rate &amp; stance - Business Standard</title><link>https://news.google.com/rss/articles/BBB</link><pubDate>Fri, 11 Dec 2026 09:00:00 GMT</pubDate><source url="https://bs.com">Business Standard</source></item>
<item><title>Broken item</title><link>http://insecure.example</link><pubDate>Fri, 11 Dec 2026 09:00:00 GMT</pubDate></item>
</channel></rss>`;

describe("needsWebSearch", () => {
  it.each(["What is the latest news on Infosys?", "why is Nifty falling today", "Q2 results of TCS", "आज का बाजार", "any announcement from RBI"])("flags %s", (q) => {
    expect(needsWebSearch(q)).toBe(true);
  });
  it.each(["What is an IPO GMP?", "Explain how SIP works", "How is LTCG taxed on equity?"])("leaves %s", (q) => {
    expect(needsWebSearch(q)).toBe(false);
  });
  it("honours on/off over auto", () => {
    expect(shouldUseWeb("on", "what is SIP")).toBe(true);
    expect(shouldUseWeb("off", "news today")).toBe(false);
    expect(shouldUseWeb("auto", "news today")).toBe(true);
    expect(parseWebPreference(undefined, true)).toBe("on");
    expect(parseWebPreference("nonsense", undefined)).toBe("auto");
  });
});

describe("news sources", () => {
  it("parses newest first with date, dropping non-https items", () => {
    const s = parseNewsSources(RSS);
    expect(s.map((x) => x.title)).toEqual(["RBI holds repo rate & stance", "Nifty ends higher as banks lead"]);
    expect(s[0]).toMatchObject({ date: "2026-12-11", publisher: "Business Standard" });
  });
  it("caps the count", () => expect(parseNewsSources(RSS, 1)).toHaveLength(1));
  it("builds the keyless Google News URL", () => {
    expect(newsSearchUrl("a b")).toBe("https://news.google.com/rss/search?q=a%20b&hl=en-IN&gl=IN&ceid=IN:en");
    expect(newsQuery("Why is it down?", "TCS")).toBe("TCS stock Why is it down when:7d");
  });
  it("fetches through the injected fetch and rejects HTTP errors", async () => {
    const ok = vi.fn().mockResolvedValue(new Response(RSS));
    expect(await fetchNewsSources("q", ok as unknown as typeof fetch)).toHaveLength(2);
    const bad = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    await expect(fetchNewsSources("q", bad as unknown as typeof fetch)).rejects.toThrow("503");
  });
  it("renders headlines as a prompt block placed before the question", () => {
    const block = headlinesBlock(parseNewsSources(RSS));
    expect(block).toContain("2026-12-11: RBI holds repo rate & stance");
    const out = insertBeforeQuestion("## Context\nx\n\n## Client's Question\nq", block);
    expect(out.indexOf("WEB RESULTS")).toBeLessThan(out.indexOf("## Client's Question"));
    expect(insertBeforeQuestion("p", "")).toBe("p");
  });
  it("reads Gemini grounding sources, de-duplicated, https only", () => {
    const data = { candidates: [{ groundingMetadata: { groundingChunks: [
      { web: { uri: "https://a.com/x", title: "A" } }, { web: { uri: "https://a.com/x", title: "A" } },
      { web: { uri: "http://bad.com", title: "B" } }, { web: { uri: "https://c.com/y" } },
    ] } }] };
    expect(groundingSources(data)).toEqual([
      { title: "A", url: "https://a.com/x", date: null }, { title: "c.com", url: "https://c.com/y", date: null },
    ]);
    expect(groundingSources({})).toEqual([]);
  });
});

describe("trimming", () => {
  it("caps the message and ignores non-strings", () => {
    expect(trimMessage("x".repeat(5000))).toHaveLength(MAX_MESSAGE_CHARS);
    expect(trimMessage(42)).toBe("");
  });
  it("keeps the newest well-formed turns, each capped", () => {
    const h = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "ai" : "user", text: `m${i}${"y".repeat(3000)}` }));
    const t = trimHistory([...h, { role: "user" }, null]);
    expect(t).toHaveLength(MAX_HISTORY_TURNS);
    expect(t[t.length - 1].text.startsWith("m19")).toBe(true);
    expect(t.every((m) => m.text.length <= MAX_HISTORY_CHARS)).toBe(true);
    expect(trimHistory("nope")).toEqual([]);
  });
});

describe("routes", () => {
  it("finds the stock symbol", () => {
    expect(symbolFromRoute("/stock/tcs")).toBe("TCS");
    expect(symbolFromRoute("/stock/M&M?x=1")).toBe("M&M");
    expect(symbolFromRoute("/ipo")).toBeNull();
    expect(symbolFromRoute("/stock/a b")).toBeNull();
  });
  it("sanitises the route", () => {
    expect(cleanRoute("/ipo?x=1")).toBe("/ipo");
    expect(cleanRoute("javascript:alert(1)")).toBe("/");
    expect(cleanRoute(undefined)).toBe("/");
  });
});

const DATA: AssistantData = {
  indices: [
    { index_name: "NIFTY 50", trade_date: "2026-12-10", close: 24000, change_pct: 0.1 },
    { index_name: "NIFTY 50", trade_date: "2026-12-11", close: 24123.45, change_pct: -0.3 },
  ],
  flows: [
    { activity_date: "2026-12-11", category: "fii_cash", buy_cr: 1000, sell_cr: 2500 },
    { activity_date: "2026-12-11", category: "dii_cash", buy_cr: 3000, sell_cr: 1000 },
  ],
  ipos: [{ name: "Acme Ltd", board: "mainboard", status: "open", price_band_min: 100, price_band_max: 110, lot_size: 130, open_date: "2026-12-12", close_date: "2026-12-16", listing_date: null }],
  repoRate: { repo_rate: 5.25, effective_date: "2026-12-05" },
  cpi: { period: "2026-10-01", change_pct: 6.09 },
  stock: null,
  companyRecord: "",
};

describe("assistant context and prompt", () => {
  it("states the latest figures with dates and marks gaps N/A", () => {
    const c = formatAssistantContext({ ...DATA, ipos: [{ ...DATA.ipos[0], price_band_max: null }] }, "/ipo");
    expect(c).toContain("the IPO section");
    expect(c).toContain("NIFTY 50: 24,123.45 (-0.3%) as of 2026-12-11");
    expect(c).not.toContain("24,000");
    expect(c).toContain("FII net ₹-1,500 crore, DII net ₹2,000 crore");
    expect(c).toContain("price band N/A");
    expect(c).toContain("RBI repo rate: 5.25%");
    expect(c).toContain("year on year for the month of 2026-10: 6.09%");
  });
  it("puts what the question is about ahead of the market, so a long prompt keeps it", () => {
    const c = formatAssistantContext({ ...DATA, asked: "HDFC Bank: close ₹1,012" }, "/mutual-funds/abc");
    expect(c).toContain("a mutual fund's page");
    expect(c.indexOf("HDFC Bank: close")).toBeLessThan(c.indexOf("NIFTY 50"));
    expect(formatAssistantContext(DATA, "/")).not.toContain("what the question is about");
  });
  it("adds the stock on a stock page", () => {
    const c = formatAssistantContext({ ...DATA, stock: { symbol: "TCS", trade_date: "2026-12-11", close: 3500, change_pct: 1.2, high_52: 4000, low_52: 3000, pe: null, market_cap_cr: 1270000 } }, "/stock/TCS");
    expect(c).toContain("Stock TCS (as of 2026-12-11): close ₹3,500");
    expect(c).toContain("P/E N/A");
  });
  it("assembles history and keeps the question last", () => {
    const p = buildAssistantPrompt({ context: "CTX", history: [{ role: "user", text: "hi" }, { role: "ai", text: "hello" }], message: "What is GMP?" });
    expect(p).toContain("**CLIENT:** hi");
    expect(p).toContain("**ASSISTANT:** hello");
    expect(p.indexOf("CTX")).toBeLessThan(p.indexOf("## Client's Question"));
  });
});

describe("finance-only scope", () => {
  it("tells the model never to give a GMP figure for any IPO", () => {
    expect(CHAT_SYSTEM_PROMPT).toMatch(/never state, estimate or repeat a GMP figure.* for any IPO, listed or not/);
    expect(CHAT_SYSTEM_PROMPT).toContain("16 December 2026");
  });

  it("states the scope before what to answer, and again after the question", () => {
    expect(CHAT_SYSTEM_PROMPT.indexOf("SCOPE")).toBeLessThan(CHAT_SYSTEM_PROMPT.indexOf("WHAT YOU ANSWER"));
    expect(CHAT_SYSTEM_PROMPT).toContain(`reply with exactly ${OFF_TOPIC_MARKER}`);
    const p = buildAssistantPrompt({ context: "CTX", history: [], message: "Who won the match?" });
    expect(p.indexOf(SCOPE_REMINDER)).toBeGreaterThan(p.indexOf("Who won the match?"));
  });
  it.each(["OFF_TOPIC", " OFF_TOPIC.\n", "**OFF_TOPIC**", "OFF\\_TOPIC", "<think>A film question.</think>\nOFF_TOPIC", "OFF_TOPIC\n\nI cannot help with that."])("turns %j into the set reply", (answer) => {
    expect(offTopicReply(answer, "en")).toMatch(/only help with finance/);
    expect(offTopicReply(answer, "hi")).toMatch(/वित्त/);
  });
  it.each(["A SIP invests a fixed sum each month.", "That is off topic for this bond.", "<think>About SIPs, so not OFF_TOPIC</think>A SIP invests monthly.", "A SIP invests monthly. The rest is OFF_TOPIC.", "", null, { a: 1 }])("leaves %j alone", (answer) => {
    expect(offTopicReply(answer, "en")).toBeNull();
  });
});

describe("current rates", () => {
  // The models' own memory is older: on 22 Dec 2026 one gave LTCG as 10% above ₹1 lakh.
  it("gives the model the same tax rates the site's calculators use", () => {
    const { stcgRate, ltcgRate, ltcgExemption } = TAX_RULES.equity;
    expect(CHAT_SYSTEM_PROMPT).toContain(`short-term gains ${pctLabel(stcgRate.value)}`);
    expect(CHAT_SYSTEM_PROMPT).toContain(`long-term gains ${pctLabel(ltcgRate.value)} on the part above ₹${ltcgExemption.value / 100_000} lakh`);
    expect(CHAT_SYSTEM_PROMPT).toContain(`${pctLabel(TAX_RULES.cess.value)} cess`);
  });
  it("gives the same STT rates as the brokerage calculator", () => {
    const rate = (key: SegmentKey) => `${+(segmentByKey(key).sttSell * 100).toFixed(4)}%`;
    expect(CHAT_SYSTEM_PROMPT).toContain(`delivery ${rate("equity_delivery")} each on buy and sell, intraday ${rate("equity_intraday")} on sell, futures ${rate("futures")} on sell, options ${rate("options")} of premium on sell`);
  });
});

describe("system prompt", () => {
  it("answers general questions but keeps the compliance rules", () => {
    expect(CHAT_SYSTEM_PROMPT).toMatch(/General market, finance and concept questions/);
    expect(CHAT_SYSTEM_PROMPT).not.toMatch(/one listed Indian company/);
    expect(CHAT_SYSTEM_PROMPT).toMatch(/Never give a buy, sell, hold/);
    expect(CHAT_SYSTEM_PROMPT).toMatch(/not a SEBI-registered Research Analyst or Investment Adviser/);
    expect(CHAT_SYSTEM_PROMPT).not.toContain("—");
  });
});
