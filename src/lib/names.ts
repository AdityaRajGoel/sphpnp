/** Registers and filings give many names in capitals; these put them in ordinary case. Mixed-case names stay as filed. */

const LOWER = new Set(["of", "and", "the", "for", "in"]);
const SHORT_WORDS = new Set(["co", "ltd", "pvt", "inc", "llp", "new", "sea", "oil", "gas", "raj", "sun", "one", "air", "car", "tea", "sri", "shri", "big", "fit"]);
const ACRONYMS = new Set(["ICICI", "IDBI", "IDFC", "IIFL", "NIIT", "LLP", "ONGC", "IRCON", "NCDEX", "ESDS", "CEAT", "BEML", "BASF", "GAIL", "MOIL", "NOCIL", "ICRA", "IFCI", "CESC", "RITES", "KIOCL"]);

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** "K V KAMATH" -> "K V Kamath". */
export function personName(name: string): string {
  return /[a-z]/.test(name) ? name : name.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** "HDFC BANK LIMITED" -> "HDFC Bank Limited": short words and words without a vowel are taken for initials. */
export function companyName(name: string): string {
  if (/[a-z]/.test(name)) return name;
  return name.replace(/[A-Z]+/g, (word, at: number) => {
    const lower = word.toLowerCase();
    if (/\d/.test(name.charAt(at - 1))) return word;
    if (LOWER.has(lower)) return at === 0 ? capital(word) : lower;
    if (ACRONYMS.has(word) || !/[AEIOUY]/.test(word)) return SHORT_WORDS.has(lower) && lower !== "llp" ? capital(word) : word;
    return word.length <= 3 && !SHORT_WORDS.has(lower) ? word : capital(word);
  });
}

const TITLES = new Set(["mr", "mrs", "ms", "dr", "st", "pvt", "ltd"]);
/** "Krbl" -> "KRBL", "Ceat" -> "CEAT": some lists put initials in ordinary case. Words with a vowel change only when listed above. */
export const withInitials = (name: string): string =>
  name.replace(/\b[A-Z][a-z]{1,4}\b/g, (word) => {
    const upper = word.toUpperCase();
    return ACRONYMS.has(upper) || (!/[AEIOUY]/.test(upper) && !TITLES.has(word.toLowerCase())) ? upper : word;
  });

const COMPANY = /\b(?:limited|ltd|llp|private|pvt|bank|trust|inc|corp|corporation|company|fund|foundation|society|scheme|plc|gmbh|llc|industries|enterprises|holdings?|ventures?|services)\b/i;
/** A party to a deal can be a person or a company. */
export const partyName = (name: string): string => (COMPANY.test(name) ? companyName(name) : personName(name));

const ADDRESS_INITIALS = new Set(["MIDC", "GIDC", "SEZ", "SCO", "IT", "II", "III", "IV", "VI", "VII", "VIII", "IX"]);
const ADDRESS_SHORT = new Set(["st", "rd", "dr", "mr", "nr", "ft", "flr", "blvd"]);

const addressWord = (word: string, at: number, part: string): string => {
  const lower = word.toLowerCase();
  if (/\d/.test(part.charAt(at - 1)) && /^(?:st|nd|rd|th)$/.test(lower)) return lower;
  if (LOWER.has(lower) && at > 0) return lower;
  if (ADDRESS_INITIALS.has(word) || (!/[AEIOUY]/.test(word) && !ADDRESS_SHORT.has(lower))) return word;
  return capital(word);
};

/** "PLOT NO.14,RAJIV PARK,PHASE-III, Pune" -> "Plot No.14, Rajiv Park, Phase-III, Pune": parts already in mixed case stay. */
export const addressText = (address: string): string =>
  address.split(",").map((part) => part.trim()).filter(Boolean)
    .map((part) => (/[a-z]/.test(part) ? part : part.replace(/[A-Z]+/g, (word, at: number) => addressWord(word, at, part)))).join(", ");
