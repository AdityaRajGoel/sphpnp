/**
 * The company behind an IPO, from what the issue page and the prospectus state: its story as
 * paragraphs and lists, contact details, promoters, and the legal cases it discloses.
 * Everything is the company's own statement, laid out; nothing is judged or added.
 */
import type { CaseParty, ProspectusCases } from "../../supabase/functions/_shared/prospectus-cases";
import type { ProspectusKind } from "../../supabase/functions/_shared/prospectus-documents";
import { cleanSectionLines } from "@/lib/ipo-sections";
import { formatMinInvestment, tidySectionCell, type Ipo, type IpoPageSection } from "@/lib/ipo";
import { issueSplit } from "@/lib/ipo-insights";
import { shortDate } from "@/lib/market-data";

export type StoryBlock = { kind: "text"; text: string } | { kind: "list"; heading: string | null; items: string[] };
export type CompanyStory = { blocks: StoryBlock[]; strengths: string[] };
export type CompanyContact = { address: string | null; phone: string | null; email: string | null };

/** The document a fact came from, as a reader would name it. */
export const PROSPECTUS_NAME: Record<ProspectusKind, string> = { prospectus: "prospectus", rhp: "red herring prospectus", drhp: "draft prospectus" };

const ABOUT = /^about\b/i;
const STRENGTHS_SECTION = /^(?:competitive |key )?strengths?$/i;
const CONTACT = /^contact details$/i;
/** The source's own advertisement, printed as a section on a few pages. */
const PROMOTION = /\bIPO consulting\b/i;
const STRENGTHS = /^(?:(?:competi?t+i?t?i?ve|key|business|company(?:['\u2019]s)?)\s+)?strengths?\s*:?$/i;
/** "Product Portfolio", "Core Business Activities": a heading that lost its colon. */
const BARE_HEADING = /^(?:(?:core|key|main|our|the|company|business|product|products|service|services)\s+)*(?:portfolio|offerings?|activities|verticals?|segments?|model|products|services|operations)$/i;
/** A sentence of its own, which ends the list above it: "As of June 30, 2026, the Company had …". */
const SENTENCE = /^(?:As (?:of|on|at)\s?\w|The [Cc]ompany|The [Gg]roup|It |Its |In |Additionally|Further|Over |With |During |Currently)/;
const PROMOTER_LINE = /^company promoters?\s*:/i;
const HEADING_MAX = 64;
const POINT_MAX = 320;
const SENTENCE_MIN = 110;
/** "Panchakarma Therapies: Detoxification and …": a named point, however long. */
const NAMED_POINT = /^[A-Z][^.:]{2,60}:\s/;

const linesOf = (section: IpoPageSection | undefined): string[] => cleanSectionLines(section?.lines ?? []).map((line) => tidySectionCell(line)).filter(Boolean);
const endsAsHeading = (line: string): boolean => /:\s*-?$/.test(line);
const withoutColon = (line: string): string => line.replace(/^\d+[.)]\s*/, "").replace(/\s*:\s*-?$/, "");

type OpenList = { heading: string | null; items: string[] };

/** Whether a line still belongs to the list above it, or is a paragraph of its own. */
function continuesList(list: OpenList, line: string): boolean {
  const named = NAMED_POINT.test(line);
  if (line.length > POINT_MAX && !named) return false;
  if (list.items.length === 0) return true;
  if (SENTENCE.test(line)) return false;
  // After "Roads: …" and "Bridges: …", or after a few short names, a full sentence starts a new paragraph.
  const isSentence = !named && line.length > SENTENCE_MIN && line.endsWith(".");
  const plainBefore = list.items.every((item) => NAMED_POINT.test(item)) || list.items.every((item) => item.length < SENTENCE_MIN / 2);
  return !(isSentence && plainBefore);
}

/** The issue page's description as paragraphs and lists, with the strengths the company claims kept apart. */
export function companyStory(sections: readonly IpoPageSection[]): CompanyStory {
  const blocks: StoryBlock[] = [];
  const strengths: string[] = [];
  let list: OpenList | null = null;
  let inStrengths = false;
  const startList = (heading: string | null) => { closeList(); inStrengths = false; list = { heading, items: [] }; };
  const closeList = () => {
    if (list && list.items.length > 0) blocks.push({ kind: "list", ...list });
    list = null;
  };
  for (const line of linesOf(sections.find((s) => ABOUT.test(s.title)))) {
    const isShortHeading = (endsAsHeading(line) && line.length <= HEADING_MAX) || BARE_HEADING.test(line);
    if (STRENGTHS.test(line)) { closeList(); inStrengths = true; }
    else if (isShortHeading) startList(withoutColon(line));
    else if (endsAsHeading(line)) { startList(null); blocks.push({ kind: "text", text: line.replace(/\s*-$/, "") }); }
    else if (inStrengths) strengths.push(line);
    else if (list && continuesList(list, line)) list = addItem(list, line);
    else { closeList(); blocks.push({ kind: "text", text: line }); }
  }
  closeList();
  const own = linesOf(sections.find((s) => STRENGTHS_SECTION.test(s.title)));
  return { blocks, strengths: strengths.length > 0 ? strengths : own };
}

const addItem = (list: OpenList, line: string): OpenList => ({ ...list, items: [...list.items, line] });

const EMAIL = /[^\s@,;]+@[^\s@,;]+\.[A-Za-z]{2,}/;
const PHONE = /^[+(]?\d[\d\s()/,+-]{6,}$/;

/** "X Ltd. Address", address lines, phone, email -> the three facts. */
export function companyContact(sections: readonly IpoPageSection[]): CompanyContact {
  const lines = (sections.find((s) => CONTACT.test(s.title))?.lines ?? []).map((l) => l.trim()).filter(Boolean);
  const email = lines.map((l) => EMAIL.exec(l)?.[0]).find(Boolean) ?? null;
  const phone = lines.find((l) => PHONE.test(l)) ?? null;
  const address = lines.slice(1).filter((l) => !EMAIL.test(l) && !PHONE.test(l)).map((l) => l.replace(/\s*,\s*$/, "").replace(/\s+,/g, ",").replace(/,(?=\S)/g, ", "));
  return { email, phone, address: address.length > 0 ? address.join(", ") : null };
}

/** "Company Promoters: A, B and C." -> "A, B and C". */
export function companyPromoters(sections: readonly IpoPageSection[]): string | null {
  const line = sections.flatMap((s) => s.lines).find((l) => PROMOTER_LINE.test(l));
  return line ? tidySectionCell(line.replace(PROMOTER_LINE, "")).replace(/[.\s]+$/, "") || null : null;
}

/** "Incorporated on August 26, 2013, …" -> "August 26, 2013"; falls back to the year in the registration number. */
export function incorporated(story: CompanyStory, cinYear: number | null): string | null {
  const first = story.blocks.find((b) => b.kind === "text");
  const said = first?.kind === "text" ? /\b(?:[Ii]ncorporated|[Ff]ounded|[Ee]stablished) (?:on|in)\s*((?:\d{1,2}(?:st|nd|rd|th)? )?(?:[A-Z][a-z]+,? )?(?:\d{1,2}, ?)?\d{4})\b/.exec(first.text)?.[1] : undefined;
  return said ?? (cinYear === null ? null : String(cinYear));
}

/** Sections the company card shows, so "Full issue details" does not print them again. */
export function withoutCompanySections(sections: readonly IpoPageSection[]): IpoPageSection[] {
  return sections
    .filter((s) => !ABOUT.test(s.title) && !STRENGTHS_SECTION.test(s.title) && !CONTACT.test(s.title) && !PROMOTION.test(s.title))
    .map((s) => (s.lines.some((l) => PROMOTER_LINE.test(l)) ? { ...s, lines: s.lines.filter((l) => !PROMOTER_LINE.test(l)) } : s));
}

// ---------------------------------------------------------------- legal cases

export type CaseRow = ProspectusCases & { label: string; total: number };
const PARTY_ORDER: CaseParty[] = ["company", "subsidiaries", "promoters", "directors", "leaders"];
const CASE_LABEL: Record<CaseParty, Record<ProspectusCases["side"], string>> = {
  company: { against: "Against the company", by: "Filed by the company" },
  subsidiaries: { against: "Against subsidiaries", by: "Filed by subsidiaries" },
  promoters: { against: "Against promoters", by: "Filed by promoters" },
  directors: { against: "Against directors", by: "Filed by directors" },
  leaders: { against: "Against promoters and directors", by: "Filed by promoters and directors" },
};
const totalOf = (c: ProspectusCases): number => [c.criminal, c.tax, c.regulatory, c.disciplinary, c.civil].reduce<number>((sum, n) => sum + (n ?? 0), 0);

/** Cases against each party, always shown; then cases a party filed itself, when there are any. */
export function caseRows(cases: readonly ProspectusCases[]): CaseRow[] {
  const rows = cases.map((c) => ({ ...c, label: CASE_LABEL[c.party][c.side], total: totalOf(c) }));
  const inOrder = (side: ProspectusCases["side"]) => PARTY_ORDER.flatMap((party) => rows.filter((r) => r.party === party && r.side === side));
  return [...inOrder("against"), ...inOrder("by").filter((r) => r.total > 0)];
}

const CRORE = 1e7, LAKH = 1e5;
const upTo2 = (n: number): string => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
/** "₹9.52 Cr", "₹17.2 lakh", "₹8,500": small claims would read as zero crore. */
export function caseAmount(rupees: number): string {
  if (rupees >= CRORE) return `₹${upTo2(rupees / CRORE)} Cr`;
  if (rupees >= LAKH) return `₹${upTo2(rupees / LAKH)} lakh`;
  return `₹${Math.round(rupees).toLocaleString("en-IN")}`;
}

// ---------------------------------------------------------------- the issue in a few sentences

const croreText = (n: number): string => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })} crore`;
/** The two parts are only named when they add up to the issue size, give or take rounding. */
const SPLIT_TOLERANCE = 0.01;

function moneySentence(ipo: Ipo, done: boolean): string | null {
  const size = ipo.issue_size_crore;
  if (size === null) return null;
  const { fresh, ofs } = issueSplit(ipo);
  const opening = `This ${ipo.board === "sme" ? "SME" : "mainboard"} IPO ${done ? "was" : "is"} for ${croreText(size)}`;
  if (Math.abs(fresh + ofs - size) > size * SPLIT_TOLERANCE) return `${opening}.`;
  if (fresh && ofs) return `${opening}: ${croreText(fresh)} in new shares, which goes to the company, and ${croreText(ofs)} in shares sold by existing shareholders, which goes to them.`;
  if (fresh) return `${opening}, all in new shares, so the money goes to the company.`;
  return `${opening}, all in shares sold by existing shareholders, so none of the money goes to the company.`;
}

function biddingSentence(ipo: Ipo, today: string): string | null {
  if (!ipo.open_date || !ipo.close_date) return null;
  const dates = `from ${shortDate(ipo.open_date)} to ${shortDate(ipo.close_date)}`;
  const verb = ipo.close_date < today ? "Bidding ran" : ipo.open_date > today ? "Bidding will run" : "Bidding is open";
  const [low, high] = [ipo.price_band_min ?? ipo.price_band_max, ipo.price_band_max ?? ipo.price_band_min];
  if (low === null || high === null) return `${verb} ${dates}.`;
  const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
  return `${verb} ${dates}, at ${low === high ? rupees(low) : `${rupees(low)} to ${rupees(high)}`} a share.`;
}

function smallestSentence(ipo: Ipo, done: boolean): string | null {
  const min = formatMinInvestment(ipo);
  const shares = ipo.min_investment_shares;
  if (!min || shares === null) return null;
  return `The smallest application ${done ? "was" : "is"} ${min.amount}, for ${shares.toLocaleString("en-IN")} shares.`;
}

function listingSentence(ipo: Ipo, today: string): string | null {
  if (!ipo.listing_date) return null;
  return ipo.status === "listed" || ipo.listing_date < today ? `The shares listed on ${shortDate(ipo.listing_date)}.` : `The shares are due to list on ${shortDate(ipo.listing_date)}.`;
}

/** What the issue is, in plain sentences built from its own record. */
export function issueSummary(ipo: Ipo, today: string): string[] {
  const done = ipo.close_date !== null && ipo.close_date < today;
  return [moneySentence(ipo, done), biddingSentence(ipo, today), smallestSentence(ipo, done), listingSentence(ipo, today)].filter((s): s is string => s !== null);
}
