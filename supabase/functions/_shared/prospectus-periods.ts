/** The period a column of a prospectus table is about, from its heading: a financial year, or the months since April. */

/** `months` is the length of the period up to `end`; 12 is a full year. */
export interface Period { end: string; months: number }

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const YEAR = "(20\\d\\d|\\d\\d)(?!\\d)";
/** Each way a date is printed, with the places of its day, month and year. */
const DATES: [RegExp, [number, number, number]][] = [
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,-]*${MONTH}[\\s,.'’-]*${YEAR}`, "gi"), [1, 2, 3]],
  [new RegExp(`\\b${MONTH}[\\s.-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s,.'’-]+${YEAR}`, "gi"), [2, 1, 3]],
  [/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/g, [1, 2, 3]],
];
/** "March 2026": the month a period ends in. */
const MONTH_YEAR = new RegExp(`\\b${MONTH}[\\s,.'’-]*(20\\d\\d)\\b`, "gi");
/** "FY 2025", "FY25", "Fiscal 2024-25", "2024-25", "FY 2023-2024": the year it ends in. */
const FISCAL = /(?:\b(?:FY|F\.Y\.?|fiscals?(?:\s+years?)?|financial\s+years?)\s*[-']?\s*(?:20)?(\d\d)(?!\d)(?:\s*[-\u2013/]\s*(?:20)?(\d\d)(?!\d))?|\b20(\d\d)\s*[-\u2013/]\s*(?:20)?(\d\d)(?!\d))/gi;
const NUMBER_WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const LENGTH = new RegExp(`\\b(\\d{1,2}|${NUMBER_WORDS.join("|")})\\s*\\(?\\d{0,2}\\)?[\\s-]*months?\\b`, "i");
const APRIL = 4;

const pad = (n: number): string => String(n).padStart(2, "0");
const lastDay = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();
const fullYear = (text: string): number => (text.length === 4 ? Number(text) : 2000 + Number(text));

/** Every full date in a text, in the order printed. */
export function datesIn(text: string): string[] {
  return DATES.flatMap(([re, [d, m, y]]) => [...text.matchAll(re)].flatMap((found) => {
    const day = Number(found[d]), month = /^\d/.test(found[m]) ? Number(found[m]) : MONTHS.indexOf(found[m].slice(0, 3).toLowerCase()) + 1;
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? [{ at: found.index, date: `${fullYear(found[y])}-${pad(month)}-${pad(day)}` }] : [];
  })).sort((a, b) => a.at - b.at).map((found) => found.date);
}
const monthEnds = (text: string): string[] => [...text.matchAll(MONTH_YEAR)].map((m) => {
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  return `${m[2]}-${pad(month)}-${pad(lastDay(Number(m[2]), month))}`;
});
/** A year is only a year when its two halves follow each other: "2024-25", never "2024-31". */
const fiscalYears = (text: string): string[] => [...text.matchAll(FISCAL)].flatMap((m) => {
  const first = Number(m[1] ?? m[3]), second = m[2] ?? m[4];
  if (second === undefined) return [`${2000 + first}-03-31`];
  return Number(second) === first + 1 ? [`${2000 + first + 1}-03-31`] : [];
});
const monthsSinceApril = (end: string): number => ((Number(end.slice(5, 7)) - APRIL + 12) % 12) + 1;

/** null when the text names no period, or more than one. */
export function periodOf(heading: string): Period | null {
  const text = heading.replace(/\s+/g, " ");
  const whole = [...new Set(datesIn(text))], dates = (whole.length ? whole : [...new Set(monthEnds(text))]).sort();
  const years = fiscalYears(dates.length ? text.replace(DATES[2][0], " ") : text);
  const ends = [...new Set([...dates, ...years])].sort();
  const word = LENGTH.exec(text)?.[1].toLowerCase();
  const said = word === undefined ? null : NUMBER_WORDS.indexOf(word) + 1 || Number(word);
  const isSpan = dates.length === 2 && years.length === 0 && dates[0].endsWith("-01") && Date.parse(dates[1]) - Date.parse(dates[0]) < 366 * 86_400_000;
  if (ends.length !== 1 && !isSpan) return null;
  const end = ends[ends.length - 1];
  if (isSpan) return { end, months: (Number(end.slice(0, 4)) - Number(dates[0].slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(dates[0].slice(5, 7)) + 1 };
  if (said !== null && said <= 12) return { end, months: said };
  return { end, months: /year\s+end/i.test(text) && !/period/i.test(text) ? 12 : monthsSinceApril(end) };
}
