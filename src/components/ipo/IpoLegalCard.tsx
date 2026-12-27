import { Scale } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { Ipo } from "@/lib/ipo";
import { caseAmount, caseRows, PROSPECTUS_NAME, type CaseRow } from "@/lib/ipo-company";
import { shortDate } from "@/lib/market-data";

type CountColumn = { key: "criminal" | "tax" | "regulatory" | "disciplinary" | "civil"; label: string };
const COLUMNS: CountColumn[] = [
  { key: "criminal", label: "Criminal" },
  { key: "tax", label: "Tax" },
  { key: "regulatory", label: "Regulatory" },
  { key: "disciplinary", label: "SEBI or exchange action" },
  { key: "civil", label: "Civil" },
];

const cell = (value: number | null): string => (value === null ? "—" : value.toLocaleString("en-IN"));

function CaseTable({ rows }: { rows: CaseRow[] }) {
  // A type of case with none against anyone, or never stated, is a column of dashes: it is left out.
  const columns = COLUMNS.filter(({ key }) => rows.some((r) => (r[key] ?? 0) > 0));
  const hasAmount = rows.some((r) => r.amount !== null);
  return (
    <div className="mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Legal cases table">
      <table className="data-table w-full text-sm">
        <caption className="sr-only">Pending legal cases disclosed in the prospectus, by who they involve and type</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 bg-card pr-3 text-left">Cases</th>
            {columns.map((c) => <th key={c.key} scope="col" className="num px-2 sm:px-3">{c.label}</th>)}
            <th scope="col" className="num px-2 sm:px-3">Total</th>
            {hasAmount && <th scope="col" className="num whitespace-nowrap pl-3">Amount involved</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-border">
              <th scope="row" className="sticky left-0 bg-card pr-3 text-left font-normal">{r.label}</th>
              {columns.map((c) => <td key={c.key} className="num px-2 sm:px-3">{cell(r[c.key])}</td>)}
              <td className="num px-2 sm:px-3 font-semibold">{cell(r.total)}</td>
              {hasAmount && <td className="num whitespace-nowrap pl-3">{r.amount === null ? "—" : caseAmount(r.amount)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The prospectus's own count of pending cases. Numbers only: what a case means for the company is not judged here. */
export default function IpoLegalCard({ ipo }: { ipo: Ipo }) {
  const facts = ipo.company_facts;
  const rows = caseRows(facts?.cases ?? []);
  if (!facts || rows.length === 0) return null;
  const anyCases = rows.some((r) => r.total > 0);
  const name = PROSPECTUS_NAME[facts.document_kind];
  const link = <a href={facts.document_url} target="_blank" rel="noopener noreferrer" className="font-medium text-secondary underline underline-offset-2">{name}</a>;
  return (
    <Card className="min-w-0"><CardContent className="p-4 md:p-6">
      <div className="flex items-start gap-2">
        <Scale className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 className="text-h3">Legal cases disclosed</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Companies must list pending cases before selling shares.</p>
        </div>
      </div>
      {anyCases ? <CaseTable rows={rows} /> : <p className="mt-4 text-sm">The summary table in the prospectus shows no pending cases.</p>}
      <p className="mt-4 text-xs text-muted-foreground">
        <span>Counts as printed in the </span>{link}{facts.document_date && <span>, {shortDate(facts.document_date)}</span>}<span>.</span>{" "}
        {anyCases && <span>A dash means the document gives no figure. Civil cases are those the company treats as material, and amounts cover only cases it could put a figure on. Cases can be added, settled or dismissed after that date.</span>}
      </p>
    </CardContent></Card>
  );
}
