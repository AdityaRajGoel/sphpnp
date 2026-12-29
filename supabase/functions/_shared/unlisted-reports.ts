/** The newest annual report an unlisted company publishes on its own investor page. Pure. */
export interface PublishedReport { url: string; fiscal_year: number }

const REPORT = /annual[\s_%-]*report|\bAR[\s_-]*(?:20\d\d|FY)/i;
/** Papers that go with a report, and other companies' reports on the same page. */
const NOT_THE_REPORT = /secretarial|annual[\s_-]*return|\bMGT\b|notice|subsidiar|\bCSR\b|corrigend|disclosure|half[\s_-]*year|quarter|abridged/i;
const FIRST_YEAR = 2015, MONTH_YEARS_END = 3;
/** An older one is no longer what the company looks like. */
const OLDEST_REPORT_YEARS = 2;
const plain = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const decoded = (text: string): string => { try { return decodeURIComponent(text); } catch { return text; } };

const lastFullYear = (today: string): number => Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) <= MONTH_YEARS_END ? 1 : 0);

/** "2025-26", "FY26", "FY 2025-2026" and "2026" are all the year to March 2026. Null without one, or when it is still to end. */
export function reportYear(text: string, today: string): number | null {
  const pairs = [...text.matchAll(/(?<!\d)(?:20)?(\d{2})\s?[-–_/ ]\s?(?:20)?(\d{2})(?!\d)/g)].filter(([, a, b]) => Number(b) - Number(a) === 1).map(([, , b]) => 2000 + Number(b));
  const coded = [...text.matchAll(/\bF\.?Y\.?[\s_-]*'?(?:20)?(\d{2})(?!\d)/gi)].map((m) => 2000 + Number(m[1]));
  const alone = [...text.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)].map((m) => Number(m[1]));
  const years = [pairs, coded, alone].find((found) => found.length > 0) ?? [];
  const year = Math.max(0, ...years);
  return year >= FIRST_YEAR && year <= lastFullYear(today) ? year : null;
}

export function latestAnnualReport(html: string, page: string, today: string): PublishedReport | null {
  const found = [...html.matchAll(/<a\b[^>]*\bhref=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap(([, href, inner]): PublishedReport[] => {
    let url: URL;
    try { url = new URL(href.replace(/&amp;/g, "&").trim(), page); } catch { return []; }
    const file = decoded(`${url.pathname.split("/").pop() ?? ""}${url.search}`), label = plain(inner);
    if (url.protocol !== "https:" || !/\.pdf(?:$|[?&])/i.test(`${url.pathname}${url.search}`)) return [];
    if (!REPORT.test(`${label} ${file}`.replace(/_/g, " ")) || NOT_THE_REPORT.test(`${label} ${file}`)) return [];
    // The words of the link come first: a file is often put up under a name of its own.
    const year = reportYear(label, today) ?? reportYear(file, today);
    return year ? [{ url: url.href, fiscal_year: year }] : [];
  });
  return found.filter((r) => r.fiscal_year >= lastFullYear(today) - OLDEST_REPORT_YEARS).sort((a, b) => b.fiscal_year - a.fiscal_year)[0] ?? null;
}
