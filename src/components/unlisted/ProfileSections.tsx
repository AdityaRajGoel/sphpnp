import { fiscalYear, type AnnualFacts } from "@/lib/annual-report";
import { AutoTerm } from "@/components/ui/term";
import { formatFounders, formatIndustry, splitLeadIn } from "@/components/unlisted/unlisted-text";
import { formatEps, formatTableCrore, shortFinancialYear } from "@/lib/unlisted-format";
import { statementRatios, statementTitle } from "@/lib/unlisted-margins";
import { dedupeParagraphs, type Profile, type ProfileFacts, type StatementRow } from "../../../supabase/functions/_shared/unlisted-profile";

/** The profile's paragraphs not already said by `existing`, so the About section never repeats itself. */
export function extraAbout(existing: string[], summary: string[]): string[] {
  return dedupeParagraphs([...existing, ...summary]).filter((p) => !existing.includes(p));
}

/** Statement cells: one decimal throughout (₹ crore), two for per-share rows such as EPS. */
const fmt = (n: number | null, perShare = false) =>
  n === null ? "–" : perShare ? formatEps(n).replace("₹", "") : formatTableCrore(n);

/** The link's host only: the full URL (path, query) is never shown. */
export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function BulletList({ id, title, items, columns }: { id: string; title: string; items: string[]; columns: boolean }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 id={id} className="font-semibold">{title}</h3>
      <ul aria-labelledby={id} className={`list-disc pl-5 text-sm text-muted-foreground ${columns && items.length > 1 ? "gap-x-10 md:columns-2" : ""}`}>
        {items.map((s) => {
          const { lead, text } = splitLeadIn(s);
          return <li key={s} className="mb-2 break-inside-avoid last:mb-0">{lead && <strong className="font-medium text-foreground">{lead}: </strong>}{text}</li>;
        })}
      </ul>
    </div>
  );
}

const lengthOf = (items: string[]) => items.reduce((n, s) => n + s.length, 0);
/** Close enough in length to sit side by side without a hole under the shorter list. */
const similarLength = (a: string[], b: string[]) => {
  const [short, long] = [lengthOf(a), lengthOf(b)].sort((x, y) => x - y);
  return short > 0 && long / short <= 1.5;
};

/** Strengths and risks, side by side when they are about as long, neutral in colour: no verdict is implied. */
export function StrengthsRisks({ profile }: { profile: Profile }) {
  if (profile.strengths.length === 0 && profile.weaknesses.length === 0) return null;
  const sideBySide = similarLength(profile.strengths, profile.weaknesses);
  return (
    <section aria-labelledby="sr-h" className="space-y-3">
      <h2 id="sr-h" className="text-h3">Strengths and risks</h2>
      <div className={`grid gap-6 rounded-xl border bg-card p-4 md:p-5 ${sideBySide ? "md:grid-cols-2 md:gap-x-10" : ""}`}>
        {profile.strengths.length > 0 && <BulletList id="sr-s" title="Strengths" items={profile.strengths} columns={!sideBySide} />}
        {profile.weaknesses.length > 0 && <BulletList id="sr-r" title="Risks" items={profile.weaknesses} columns={!sideBySide} />}
      </div>
    </section>
  );
}

type FactRow = [label: string, value: string | null, href?: string];

function factRows(f: ProfileFacts, isin: string | null, investorPage: string | null, hasOfferDocument: boolean, report: AnnualFacts | null): FactRow[] {
  // A directory's "Not Filed" can be older than the offer document this page lists from SEBI.
  const drhpStatus = hasOfferDocument && /not\s+filed/i.test(f.drhp_status ?? "") ? null : f.drhp_status;
  return [
    ["CIN", f.cin],
    ["ISIN", isin ?? f.isin],
    ["Face value", f.face_value === null ? null : `₹${fmt(f.face_value)}`],
    ["Book value", f.book_value === null ? null : `₹${fmt(f.book_value)}`],
    ["DRHP status", drhpStatus],
    ["Website", f.website ? hostnameOf(f.website) : null, f.website ?? undefined],
    ["Latest annual report", report ? fiscalYear(report.fiscal_year) : null, report?.document_url],
    [report ? "Older reports" : "Annual reports", investorPage ? "Investor page" : null, investorPage ?? undefined],
    ["Founded", f.founded_year == null ? null : String(f.founded_year)],
    ["Headquarters", f.headquarters ?? null],
    ["Founders", formatFounders(f.founders)],
    ["Employees", f.employees == null ? null : f.employees.toLocaleString("en-IN")],
    ["Industry", formatIndustry(f.industry)],
    ["Parent company", f.parent ?? null],
  ];
}

/** Label-and-value facts in a card: the same grid for the company's facts and its registration. */
export const FACT_LIST = "grid grid-cols-2 gap-x-4 gap-y-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 md:p-5";

/** Identifiers are read character by character: they never wrap mid-code. */
const IDENTIFIERS = new Set(["CIN", "ISIN"]);

export function CompanyFacts({ profile, isin, hasOfferDocument = false, report = null }: { profile: Profile; isin: string | null; hasOfferDocument?: boolean; report?: AnnualFacts | null }) {
  const rows = factRows(profile.facts, isin, profile.investor_page ?? null, hasOfferDocument, report).filter((r) => r[1] !== null && r[1].trim() !== "");
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="facts-h" className="space-y-3">
      <h2 id="facts-h" className="text-h3">Company facts</h2>
      <dl className={FACT_LIST}>
        {rows.map(([label, value, href]) => (
          <div key={label} className={`min-w-0 ${IDENTIFIERS.has(label) ? "max-sm:col-span-2" : ""}`}>
            <dt className="text-xs text-muted-foreground"><AutoTerm>{label}</AutoTerm></dt>
            <dd className={`mt-1 font-semibold tabular-nums ${IDENTIFIERS.has(label) ? "whitespace-nowrap text-[0.8125rem] sm:text-sm" : "break-words"}`}>
              {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-secondary hover:underline">{value}</a> : value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function StatementTable({ id, title, years, rows, percent = false }: { id: string; title: string; years: string[]; rows: StatementRow[]; percent?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-3">
      <h2 id={id} className="text-h3">{title}</h2>
      <p className="text-sm text-muted-foreground">{percent ? "Worked out from the statement above." : "₹ crore, financial years ending March."}</p>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table aria-labelledby={id} className="w-full min-w-max text-sm">
          <thead className="bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">{percent ? "%" : "₹ crore"}</th>
              {years.map((y) => <th key={y} scope="col" className="px-4 py-2.5 text-right font-medium">{shortFinancialYear(y)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.title}>
                <th scope="row" className="whitespace-nowrap px-4 py-2.5 text-left font-medium"><AutoTerm>{statementTitle(r.title)}</AutoTerm></th>
                {years.map((y, i) => <td key={y} className="px-4 py-2.5 text-right tabular-nums">{fmt(r.values[i] ?? null, /\b(?:EPS|per share|DPS)\b/i.test(r.title))}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** `withRatios`: growth and margins too, for a company whose Financials table does not already show them. */
export function ProfileStatements({ profile, withRatios = false }: { profile: Profile; withRatios?: boolean }) {
  const s = profile.statements;
  if (!s) return null;
  return (
    <>
      <StatementTable id="pl-h" title="Profit and loss" years={s.years} rows={s.profit_loss} />
      {withRatios && <StatementTable id="gm-h" title="Growth and margins" years={s.years} rows={statementRatios(s.profit_loss)} percent />}
      <StatementTable id="bs-h" title="Balance sheet" years={s.years} rows={s.balance_sheet} />
    </>
  );
}

function PeopleList({ title, people }: { title: string; people: Profile["board"] }) {
  if (people.length === 0) return null;
  return (
    <div className="min-w-0">
      <h3 className="mb-2 font-semibold">{title}</h3>
      <ul className="grid gap-x-6 gap-y-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2 md:p-5 xl:grid-cols-3">
        {people.map((p) => (
          // Name above role: a long role ("Managing Director & Chief Executive Officer") beside the
          // name squeezed the name to one letter per line in the two-column layout (Dec 2026).
          <li key={`${p.name}-${p.role}`} className="min-w-0">
            <p className="break-words font-medium">{p.name}</p>
            {p.role && <p className="mt-0.5 break-words text-xs text-muted-foreground">{p.role}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BoardAndManagement({ profile }: { profile: Profile }) {
  if (profile.board.length === 0 && profile.management.length === 0) return null;
  return (
    <section aria-labelledby="board-h" className="space-y-3">
      <h2 id="board-h" className="text-h3">Board and management</h2>
      {/* One list under the other: ten directors beside three managers left most of a column blank. */}
      <div className="space-y-5">
        <PeopleList title="Board of directors" people={profile.board} />
        <PeopleList title="Senior management" people={profile.management} />
      </div>
    </section>
  );
}
