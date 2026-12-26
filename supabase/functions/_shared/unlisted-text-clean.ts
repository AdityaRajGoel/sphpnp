/**
 * Cleaning for company descriptions taken from unlisted-share directories, shared by the
 * parsers (unlisted-profile.ts, unlisted-company.ts) and the page (src/components/unlisted).
 *
 * Directory texts carry their own plugs - "please consider downloading and installing our
 * Android App", "check the live prices of other unlisted shares", "contact us on WhatsApp" -
 * which read as ours on our page (PharmEasy, Dec 2026). Those sentences are dropped. Long
 * texts are cut at a sentence end: a hard character cap left "These capabilities enable Pharm…".
 */

/** A sentence that advertises the directory rather than describing the company. */
const PROMO = /\b(download(?:ing)?|install(?:ing)?|android app|ios app|our app|play store|app store|click here|sign ?up|register (?:now|with us|today)|contact us|call us|whatsapp|whats app|live prices?|historical prices?|other unlisted shares|unlisted share price|best (?:price|rates?)|buy (?:now|today)|sell (?:now|today)|invest now|current market price|\(?CMP\)?|market capitali[sz]ation of (?:around|about|approximately))\b/i;

/**
 * Claims our own records contradict. A directory says NCDEX "is owned by the Ministry of Finance,
 * Government of India"; its shareholders are NSE, LIC, NABARD, IFFCO and banks (Dec 2026).
 */
const UNTRUE = /\bowned by the Ministry of Finance\b/i;

/** Sentences split on ., ! or ? followed by a space; abbreviations may split early, which only costs a merge. */
// Not after an abbreviation that never ends a sentence: "Rs. 850", "Pvt. Ltd.", "No. 1", "Mr. Rao".
const SENTENCES = /(?<=[.!?])(?<!\b(?:Rs|No|Nos|Mr|Mrs|Ms|Dr|St|Co|Pvt|vs|approx|Sr|Jr)\.)\s+/;

/**
 * Where a directory's FAQ starts ("Ques. Is Lava a listed company? Ans. ... Where can I buy
 * unlisted stocks?"): its questions are about buying from them, so the text ends there.
 */
const FAQ_START = /(?:^|\s)(?:Ques\.|Ques:|Q\.\s|Q:\s|FAQs?\b|Frequently asked questions)/i;

export function dropPromoSentences(text: string): string {
  const faq = text.search(FAQ_START);
  const body = faq >= 0 ? text.slice(0, faq) : text;
  return body.split(SENTENCES).filter((s) => !PROMO.test(s) && !UNTRUE.test(s)).join(" ").replace(/\s+/g, " ").trim();
}

/** At most `max` characters, ending at the last full sentence; failing that, at a word boundary with an ellipsis. */
export function capAtSentence(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "), cut.endsWith(".") ? cut.length - 1 : -1);
  if (end > max * 0.4) return cut.slice(0, end + 1).trim();
  const space = cut.slice(0, max - 1).lastIndexOf(" ");
  return `${cut.slice(0, space > 0 ? space : max - 1).trim()}…`;
}
