/**
 * NSE and BSE label every filing with a subject from their own taxonomy. This sorts those subjects into the
 * handful of kinds a reader scans for. It reads the subject only (never the filing's text), so the same rule can
 * run in the browser and, as ilike patterns, in the database query behind the /updates filters.
 */

export type AnnouncementCategory =
  | "results" | "concall" | "presentation" | "board" | "action" | "insider" | "rating" | "routine" | "other";

type CategoryDef = { id: AnnouncementCategory; label: string; /** lower-case substrings of the subject */ patterns: string[] };

/** In precedence order: the first category with a matching pattern wins. */
export const CATEGORY_DEFS: CategoryDef[] = [
  // Routine paperwork that buries real news: hidden by default behind a toggle.
  { id: "routine", label: "Routine notices", patterns: ["loss of share certificate", "duplicate share certificate", "newspaper publication", "newspaper advertisement", "trading window"] },
  { id: "results", label: "Results", patterns: ["financial result", "results update", "integrated filing", "audited financial", "limited review"] },
  { id: "presentation", label: "Investor presentation", patterns: ["investor presentation"] },
  { id: "concall", label: "Concalls and investor meets", patterns: ["analyst", "investor meet", "con. call", "conference call", "earnings call", "transcript"] },
  { id: "board", label: "Board meetings", patterns: ["board meeting"] },
  { id: "action", label: "Dividends and corporate actions", patterns: ["dividend", "record date", "book closure", "bonus", "buyback", "buy back", "buy-back", "rights issue", "scheme of", "demerger", "amalgamation", "stock split", "sub-division"] },
  { id: "insider", label: "Insider and takeover-code disclosures", patterns: ["insider trading", "takeover", "sast", "trading plan", "substantial acq", "reg.7", "reg 7", "reg.3(3)", "reg.13"] },
  { id: "rating", label: "Credit ratings", patterns: ["credit rating"] },
];

export const CATEGORY_LABEL: Record<AnnouncementCategory, string> = {
  ...(Object.fromEntries(CATEGORY_DEFS.map((d) => [d.id, d.label])) as Record<AnnouncementCategory, string>),
  other: "Other filings",
};

/** Short tag for a row. */
export const CATEGORY_TAG: Record<AnnouncementCategory, string> = {
  results: "Results", concall: "Concall", presentation: "Presentation", board: "Board meeting", action: "Corporate action",
  insider: "Insider / SAST", rating: "Credit rating", routine: "Routine", other: "Filing",
};

export function categoriseAnnouncement(subject: string | null | undefined): AnnouncementCategory {
  const s = (subject ?? "").toLowerCase();
  if (!s) return "other";
  return CATEGORY_DEFS.find((d) => d.patterns.some((p) => s.includes(p)))?.id ?? "other";
}

export const isRoutine = (subject: string | null | undefined) => categoriseAnnouncement(subject) === "routine";

const patternsOf = (id: AnnouncementCategory): string[] => CATEGORY_DEFS.find((d) => d.id === id)?.patterns ?? [];

/** The ilike patterns that select (or, negated, exclude) one category's subjects. */
export const likePatterns = (id: AnnouncementCategory): string[] => patternsOf(id).map((p) => `%${p}%`);

/** Every pattern except those of the categories in `except`: what "other filings" is the absence of. */
export const allLikePatterns = (except: AnnouncementCategory[] = []): string[] =>
  CATEGORY_DEFS.filter((d) => !except.includes(d.id)).flatMap((d) => d.patterns.map((p) => `%${p}%`));

/** The minimal filter surface of a Supabase query builder that the subject filter uses. */
type Filterable<T> = { or(filters: string): T; not(column: string, operator: string, value: string): T };

/**
 * Narrows a query on a table with a `subject` column to one category. "other" is everything no pattern
 * matches (routine notices included only when `withRoutine`); with no category, routine notices are
 * dropped unless `withRoutine`. A row with no subject drops out of the negated forms.
 */
export function filterBySubject<T extends Filterable<T>>(query: T, category: AnnouncementCategory | null, withRoutine: boolean): T {
  if (category && category !== "other") {
    return query.or(likePatterns(category).map((p) => `subject.ilike."${p}"`).join(","));
  }
  const excluded = category === "other" ? allLikePatterns(withRoutine ? ["routine"] : []) : withRoutine ? [] : likePatterns("routine");
  return excluded.reduce((q, p) => q.not("subject", "ilike", p), query);
}
