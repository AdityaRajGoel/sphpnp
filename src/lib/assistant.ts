/** Pure helpers for the site-wide "Ask AI" assistant: context from the route, suggested questions, persistence. */

export type AssistantLanguage = "en" | "hi";
export type WebMode = "auto" | "on" | "off";
export type AssistantSource = { title: string; url: string; date: string | null };
export type SiteLink = { title: string; path: string };
export type AssistantMessage = {
  role: "user" | "ai";
  text: string;
  sources?: AssistantSource[];
  /** What the server did about web access, shown as a note when it could not search. */
  web?: "off" | "grounded" | "headlines" | "unavailable";
  /** Pages of this site on what was asked, found by the server and not by the model. */
  links?: SiteLink[];
  lang?: AssistantLanguage;
  failed?: boolean;
  retry?: string;
};

export const MAX_INPUT_CHARS = 1_000;
export const MAX_SENT_TURNS = 8;
export const MAX_STORED_MESSAGES = 40;

export type AssistantContextKey = "stock" | "ipo" | "economy" | "markets" | "funds" | "bonds" | "global" | "home" | "general";

export type AssistantContext = { key: AssistantContextKey; symbol: string | null };

export function contextFromPath(pathname: string): AssistantContext {
  const stock = /^\/stock\/([^/?#]+)/.exec(pathname);
  if (stock) return { key: "stock", symbol: decodeURIComponent(stock[1]).toUpperCase() };
  if (pathname === "/" || pathname === "") return { key: "home", symbol: null };
  if (/^\/ipo/.test(pathname)) return { key: "ipo", symbol: null };
  if (/^\/(economy|news)/.test(pathname)) return { key: "economy", symbol: null };
  if (/^\/(mutual-funds|etfs|nps|sip-calculator)/.test(pathname)) return { key: "funds", symbol: null };
  if (/^\/bonds/.test(pathname)) return { key: "bonds", symbol: null };
  if (/^\/global-markets/.test(pathname)) return { key: "global", symbol: null };
  if (/^\/(markets|market-pulse|fno|fii|indices|sectors|commodities|bulk-block-deals|52-week)/.test(pathname)) return { key: "markets", symbol: null };
  return { key: "general", symbol: null };
}

/** The storage key: one conversation per kind of page (and per stock). */
export const storageKey = (ctx: AssistantContext): string => `rf_assistant:${ctx.key}${ctx.symbol ? `:${ctx.symbol}` : ""}`;

const CHIPS: Record<AssistantLanguage, Record<AssistantContextKey, (symbol: string | null) => string[]>> = {
  en: {
    stock: (s) => [`Summarise ${s}'s key numbers`, `Latest news on ${s}`, `What are the risks in ${s}'s data?`, "Explain P/E and market cap"],
    ipo: () => ["How does IPO allotment work?", "What is a red herring prospectus?", "Which IPOs are open now?", "What is the lot size and price band?"],
    economy: () => ["What is the current repo rate?", "How does inflation affect stocks?", "Latest RBI news", "What is CPI?"],
    markets: () => ["How is Nifty doing today?", "What are FII and DII flows?", "Latest market news", "What is F&O open interest?"],
    funds: () => ["What does a fund's expense ratio do?", "How have flexi cap funds done?", "Direct or regular plan: what differs?", "How are mutual funds taxed?"],
    bonds: () => ["What is a bond's yield?", "How do sovereign gold bonds work?", "Why do bond prices fall when rates rise?", "What are treasury bills?"],
    global: () => ["How is the S&P 500 doing?", "Gold price today", "How do I buy US shares from India?", "What moves the rupee?"],
    home: () => ["How is the market today?", "How is HDFC Bank doing?", "How are gains on equity taxed?", "Gold price today"],
    general: () => ["How is the market today?", "What is a demat account?", "How does a SIP work?", "Latest market news"],
  },
  hi: {
    stock: (s) => [`${s} के मुख्य आंकड़े बताएं`, `${s} की ताज़ा खबर`, `${s} के डेटा में क्या जोखिम हैं?`, "P/E और मार्केट कैप समझाएं"],
    ipo: () => ["IPO अलॉटमेंट कैसे होता है?", "रेड हेरिंग प्रॉस्पेक्टस क्या है?", "अभी कौन से IPO खुले हैं?", "लॉट साइज़ और प्राइस बैंड क्या है?"],
    economy: () => ["रेपो रेट अभी कितना है?", "महंगाई का शेयरों पर असर कैसे पड़ता है?", "RBI की ताज़ा खबर", "CPI क्या है?"],
    markets: () => ["आज निफ्टी कैसा है?", "FII और DII फ्लो क्या है?", "बाजार की ताज़ा खबर", "F&O ओपन इंटरेस्ट क्या है?"],
    funds: () => ["एक्सपेंस रेशियो से क्या फर्क पड़ता है?", "Flexi Cap फंड का रिटर्न कैसा रहा है?", "डायरेक्ट और रेगुलर प्लान में क्या फर्क है?", "म्यूचुअल फंड पर टैक्स कैसे लगता है?"],
    bonds: () => ["बॉन्ड की यील्ड क्या होती है?", "सॉवरेन गोल्ड बॉन्ड कैसे काम करते हैं?", "ब्याज दर बढ़ने पर बॉन्ड के दाम क्यों गिरते हैं?", "ट्रेजरी बिल क्या होते हैं?"],
    global: () => ["S&P 500 कैसा चल रहा है?", "आज Gold का भाव", "भारत से अमेरिकी शेयर कैसे खरीदें?", "रुपया किन वजहों से ऊपर-नीचे होता है?"],
    home: () => ["आज बाजार कैसा है?", "HDFC Bank कैसा चल रहा है?", "इक्विटी पर टैक्स कैसे लगता है?", "आज Gold का भाव"],
    general: () => ["आज बाजार कैसा है?", "डीमैट अकाउंट क्या है?", "SIP कैसे काम करती है?", "बाजार की ताज़ा खबर"],
  },
};

export const suggestedQuestions = (ctx: AssistantContext, language: AssistantLanguage): string[] => CHIPS[language][ctx.key](ctx.symbol);

/** Two or three short next questions, by rule from what was just asked and the pages found for it. No model call. */
export function followUps(question: string, page: AssistantContext, language: AssistantLanguage, links: readonly SiteLink[] = []): string[] {
  const q = question.toLowerCase();
  // "How has Parag Parikh Flexi Cap done?" says neither fund nor stock; the page found for it does.
  const found = links.map((l) => contextFromPath(l.path)).find((c) => c.symbol || c.key === "funds" || c.key === "bonds" || c.key === "global");
  const ctx = found ?? page;
  const hi = language === "hi";
  const pick = (en: string[], hindi: string[]) => (hi ? hindi : en).slice(0, 3);
  if (/\bipos?\b|gmp|allot|listing|price band/.test(q)) return pick(["How does IPO allotment work?", "What is the lot size?", "How is listing gain taxed?"], ["IPO अलॉटमेंट कैसे होता है?", "लॉट साइज़ क्या है?", "लिस्टिंग गेन पर टैक्स कैसे लगता है?"]);
  if (/\b(sgb|bonds?|g-?secs?|treasury|yield)\b|बॉन्ड|यील्ड/.test(q)) return pick(["What is yield to maturity?", "How is bond interest taxed?", "How do sovereign gold bonds work?"], ["यील्ड टू मैच्योरिटी क्या है?", "बॉन्ड के ब्याज पर टैक्स कैसे लगता है?", "सॉवरेन गोल्ड बॉन्ड कैसे काम करते हैं?"]);
  if (/\b(mutual|funds?|sip|nav|etfs?|expense ratio)\b|म्यूचुअल|फंड/.test(q)) return pick(["How does that compare with its category?", "Direct or regular plan: what differs?", "How are mutual funds taxed?"], ["अपनी कैटेगरी के मुकाबले यह कैसा है?", "डायरेक्ट और रेगुलर प्लान में क्या फर्क है?", "म्यूचुअल फंड पर टैक्स कैसे लगता है?"]);
  if (/fii|dii|flow/.test(q)) return pick(["Why do FII flows matter?", "How is Nifty doing today?", "Latest market news"], ["FII फ्लो क्यों मायने रखता है?", "आज निफ्टी कैसा है?", "बाजार की ताज़ा खबर"]);
  if (/\brepo\b|\brbi\b|inflation|\bcpi\b|interest rate/.test(q)) return pick(["How does the repo rate affect loans?", "How does inflation affect stocks?", "Latest RBI news"], ["रेपो रेट का लोन पर क्या असर होता है?", "महंगाई का शेयरों पर असर कैसे पड़ता है?", "RBI की ताज़ा खबर"]);
  if (/\btax|stcg|ltcg|\bstt\b/.test(q)) return pick(["What is STCG vs LTCG?", "How is F&O income taxed?", "What is STT?"], ["STCG और LTCG में क्या फर्क है?", "F&O की कमाई पर टैक्स कैसे लगता है?", "STT क्या है?"]);
  if (ctx.symbol) return pick([`Where is ${ctx.symbol} against its 52-week range?`, `Latest news on ${ctx.symbol}`, "Explain P/E"], [`${ctx.symbol} 52-सप्ताह की रेंज में कहाँ है?`, `${ctx.symbol} की ताज़ा खबर`, "P/E समझाएं"]);
  if (found) {
    const own = suggestedQuestions(found, language).filter((s) => s.toLowerCase() !== q);
    return own.slice(0, 3);
  }
  return pick(["Explain this in simpler terms", "Latest market news", "How is Nifty doing today?"], ["इसे आसान भाषा में समझाएं", "बाजार की ताज़ा खबर", "आज निफ्टी कैसा है?"]);
}

/** The links of an answer that lead to a page of this site; anything else is dropped. */
export const siteLinks = (value: unknown): SiteLink[] =>
  (Array.isArray(value) ? value : []).filter((l): l is SiteLink => typeof l?.title === "string" && typeof l?.path === "string" && /^\/(?!\/)[^\\\s]*$/.test(l.path)).slice(0, 4);

/** Turns for the request: the newest, failed ones left out. */
export const historyForRequest = (messages: AssistantMessage[]) =>
  messages.filter((m) => !m.failed).slice(-MAX_SENT_TURNS).map(({ role, text }) => ({ role, text }));

export function loadMessages(key: string, storage: Pick<Storage, "getItem"> = window.sessionStorage): AssistantMessage[] {
  try {
    const raw = JSON.parse(storage.getItem(key) ?? "[]");
    return Array.isArray(raw) ? raw.filter((m) => m && (m.role === "user" || m.role === "ai") && typeof m.text === "string").slice(-MAX_STORED_MESSAGES) : [];
  } catch {
    return [];
  }
}

export function saveMessages(key: string, messages: AssistantMessage[], storage: Pick<Storage, "setItem" | "removeItem"> = window.sessionStorage): void {
  try {
    const keep = messages.filter((m) => !m.failed).slice(-MAX_STORED_MESSAGES);
    if (keep.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(keep));
  } catch {
    /* blocked or full storage: the chat lasts this view only */
  }
}
