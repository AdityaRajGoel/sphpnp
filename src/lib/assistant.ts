/** Pure helpers for the site-wide "Ask AI" assistant: context from the route, suggested questions, persistence. */

export type AssistantLanguage = "en" | "hi";
export type WebMode = "auto" | "on" | "off";
export type AssistantSource = { title: string; url: string; date: string | null };
export type AssistantMessage = {
  role: "user" | "ai";
  text: string;
  sources?: AssistantSource[];
  /** What the server did about web access, shown as a note when it could not search. */
  web?: "off" | "grounded" | "headlines" | "unavailable";
  lang?: AssistantLanguage;
  failed?: boolean;
  retry?: string;
};

export const MAX_INPUT_CHARS = 1_000;
export const MAX_SENT_TURNS = 8;
export const MAX_STORED_MESSAGES = 40;

export type AssistantContextKey = "stock" | "ipo" | "economy" | "markets" | "home" | "general";

export type AssistantContext = { key: AssistantContextKey; symbol: string | null };

export function contextFromPath(pathname: string): AssistantContext {
  const stock = /^\/stock\/([^/?#]+)/.exec(pathname);
  if (stock) return { key: "stock", symbol: decodeURIComponent(stock[1]).toUpperCase() };
  if (pathname === "/" || pathname === "") return { key: "home", symbol: null };
  if (/^\/ipo/.test(pathname)) return { key: "ipo", symbol: null };
  if (/^\/(economy|news)/.test(pathname)) return { key: "economy", symbol: null };
  if (/^\/(markets|market-pulse|fno|fii)/.test(pathname)) return { key: "markets", symbol: null };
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
    home: () => ["How is the market today?", "How does IPO allotment work?", "How are gains on equity taxed?", "How does a SIP work?"],
    general: () => ["How is the market today?", "What is a demat account?", "How does a SIP work?", "Latest market news"],
  },
  hi: {
    stock: (s) => [`${s} के मुख्य आंकड़े बताएं`, `${s} की ताज़ा खबर`, `${s} के डेटा में क्या जोखिम हैं?`, "P/E और मार्केट कैप समझाएं"],
    ipo: () => ["IPO अलॉटमेंट कैसे होता है?", "रेड हेरिंग प्रॉस्पेक्टस क्या है?", "अभी कौन से IPO खुले हैं?", "लॉट साइज़ और प्राइस बैंड क्या है?"],
    economy: () => ["रेपो रेट अभी कितना है?", "महंगाई का शेयरों पर असर कैसे पड़ता है?", "RBI की ताज़ा खबर", "CPI क्या है?"],
    markets: () => ["आज निफ्टी कैसा है?", "FII और DII फ्लो क्या है?", "बाजार की ताज़ा खबर", "F&O ओपन इंटरेस्ट क्या है?"],
    home: () => ["आज बाजार कैसा है?", "IPO अलॉटमेंट कैसे होता है?", "इक्विटी पर टैक्स कैसे लगता है?", "SIP कैसे काम करती है?"],
    general: () => ["आज बाजार कैसा है?", "डीमैट अकाउंट क्या है?", "SIP कैसे काम करती है?", "बाजार की ताज़ा खबर"],
  },
};

export const suggestedQuestions = (ctx: AssistantContext, language: AssistantLanguage): string[] => CHIPS[language][ctx.key](ctx.symbol);

/** Two or three short next questions, by rule from what was just asked. No model call. */
export function followUps(question: string, ctx: AssistantContext, language: AssistantLanguage): string[] {
  const q = question.toLowerCase();
  const hi = language === "hi";
  const pick = (en: string[], hindi: string[]) => (hi ? hindi : en).slice(0, 3);
  if (/ipo|gmp|allot|listing|price band/.test(q)) return pick(["How does IPO allotment work?", "What is the lot size?", "How is listing gain taxed?"], ["IPO अलॉटमेंट कैसे होता है?", "लॉट साइज़ क्या है?", "लिस्टिंग गेन पर टैक्स कैसे लगता है?"]);
  if (/fii|dii|flow/.test(q)) return pick(["Why do FII flows matter?", "How is Nifty doing today?", "Latest market news"], ["FII फ्लो क्यों मायने रखता है?", "आज निफ्टी कैसा है?", "बाजार की ताज़ा खबर"]);
  if (/repo|rbi|inflation|cpi|rate/.test(q)) return pick(["How does the repo rate affect loans?", "How does inflation affect stocks?", "Latest RBI news"], ["रेपो रेट का लोन पर क्या असर होता है?", "महंगाई का शेयरों पर असर कैसे पड़ता है?", "RBI की ताज़ा खबर"]);
  if (/tax|stcg|ltcg|stt/.test(q)) return pick(["What is STCG vs LTCG?", "How is F&O income taxed?", "What is STT?"], ["STCG और LTCG में क्या फर्क है?", "F&O की कमाई पर टैक्स कैसे लगता है?", "STT क्या है?"]);
  if (ctx.symbol) return pick([`Where is ${ctx.symbol} against its 52-week range?`, `Latest news on ${ctx.symbol}`, "Explain P/E"], [`${ctx.symbol} 52-सप्ताह की रेंज में कहाँ है?`, `${ctx.symbol} की ताज़ा खबर`, "P/E समझाएं"]);
  return pick(["Explain this in simpler terms", "Latest market news", "How is Nifty doing today?"], ["इसे आसान भाषा में समझाएं", "बाजार की ताज़ा खबर", "आज निफ्टी कैसा है?"]);
}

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
