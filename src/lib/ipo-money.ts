/**
 * What an IPO's money is for and what the issue costs. The source page cuts these tables off after
 * two rows for many issues, so the table read from the prospectus takes their place when there is
 * one and it has the source's own amounts. A table still cut says that it is not complete.
 */
import type { MoneyLine } from "../../supabase/functions/_shared/prospectus-money";
import type { IpoCompanyFacts, IpoPageSection } from "@/lib/ipo";
import { PROSPECTUS_NAME } from "@/lib/ipo-company";
import { shortDate } from "@/lib/market-data";

/** What the source prints where the rest of a table should be. */
const CUT = /preview limited|login to view/i;
export const CUT_SHORT_NOTE = "This table is not complete: the rest of its rows are in the prospectus.";

const CRORE = 1e7;
const crore = (rupees: number): string => (rupees / CRORE).toFixed(2);
const TABLES: { title: string; heading: string; key: "uses" | "expenses" }[] = [
  { title: "IPO Objects of the Issue", heading: "Issue Objects", key: "uses" },
  { title: "IPO Expenses", heading: "Issue Expenses", key: "expenses" },
];

const isCutRow = (row: string[]): boolean => row.some((cell) => CUT.test(cell));
export const isCutShort = (section: IpoPageSection): boolean => section.tables.some((rows) => rows.some(isCutRow));
/** The section without the notice, and with a plain sentence in its place. */
export const withCutNote = (section: IpoPageSection): IpoPageSection => (isCutShort(section)
  ? { ...section, tables: section.tables.map((rows) => rows.filter((row) => !isCutRow(row))), lines: [...section.lines, CUT_SHORT_NOTE] }
  : section);

/** Amounts in the two are rounded apart from each other. */
const ROUNDING = 0.015;
/**
 * Whether every amount the source shows is in the document's list too. An earlier draft plans other
 * amounts than the issue went out with, and a source may list the parts of a purpose the document sums.
 */
function isBorneOut(held: IpoPageSection, lines: MoneyLine[]): boolean {
  const shown = held.tables.flatMap((rows) => rows.slice(1).filter((row) => !isCutRow(row) && !row.some((cell) => /^total/i.test(cell))))
    .map((row) => Number((row.at(-1) ?? "").replace(/[₹,\s]/g, ""))).filter((n) => n > 0);
  return shown.every((n) => lines.some((line) => Math.abs(line.amount / CRORE - n) <= ROUNDING));
}

function moneyTable(heading: string, lines: MoneyLine[]): string[][] {
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return [["#", heading, "Amount (₹ Cr)"], ...lines.map((line, i) => [String(i + 1), line.label, crore(line.amount)]), ["", "Total", crore(total)]];
}

/** The issue page's sections, with the prospectus's own money tables in place of the source's. */
export function withProspectusMoney(sections: readonly IpoPageSection[], facts: IpoCompanyFacts | null | undefined): IpoPageSection[] {
  if (!facts?.money) return [...sections];
  const { money } = facts;
  const from = `As printed in the ${PROSPECTUS_NAME[facts.document_kind]}${facts.document_date ? `, ${shortDate(facts.document_date)}` : ""}.`;
  return TABLES.reduce<IpoPageSection[]>((all, { title, heading, key }) => {
    if (money[key].length === 0) return all;
    const held = all.find((s) => s.title === title);
    if (held && !isBorneOut(held, money[key])) return all;
    const ours: IpoPageSection = { title, tables: [moneyTable(heading, money[key])], lines: [...(held?.lines ?? []), from] };
    return held ? all.map((s) => (s === held ? ours : s)) : [...all, ours];
  }, [...sections]);
}
