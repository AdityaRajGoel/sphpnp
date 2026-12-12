export type ResponseLanguage = "en" | "hi";

/** Anything but the exact string "hi" is English. */
export function parseLanguage(value: unknown): ResponseLanguage {
  return value === "hi" ? "hi" : "en";
}

const HINDI_INSTRUCTION = `

LANGUAGE: Write all prose for the reader in simple, everyday Hindi (Devanagari script). Keep every number, rupee amount, percentage, date, ticker, company name and technical term (P/E, RSI, MACD, ROE, EPS and similar) exactly as given, in Latin script and digits. JSON keys and structured_data fields stay in English; only the human-readable prose (such as markdown_report) is Hindi. All the rules above still apply: describe the data only, with no buy, sell, hold, accumulate or reduce call, no rating, no entry or exit price, no stop-loss and no price target.`;

/** Appended to the system message, which no provider trims (the user prompt can be). */
export function withLanguage(systemPrompt: string, language: ResponseLanguage): string {
  return language === "hi" ? systemPrompt + HINDI_INSTRUCTION : systemPrompt;
}
