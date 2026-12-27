import { Fragment, useId, useState } from "react";
import { Card } from "@/components/ui/card";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { statementSections, type Company } from "@/lib/world-instruments";

const CURRENCY_WORDS: Record<string, string> = { USD: "US dollars", EUR: "euros", GBP: "pounds", JPY: "yen", CNY: "yuan", KRW: "won", TWD: "Taiwan dollars", CHF: "Swiss francs", AUD: "Australian dollars", CAD: "Canadian dollars", HKD: "Hong Kong dollars", SGD: "Singapore dollars" };
const endLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

/** Yearly and interim accounts: profit, margins, balance sheet and cash flow, newest first, in the currency the company reports in. */
export default function CompanyAccounts({ name, company }: { name: string; company: Company }) {
  const group = useId();
  const both = company.annual.length > 0 && company.quarterly.length > 0;
  const [yearly, setYearly] = useState(company.annual.length > 0);
  const { scale, ends, sections } = statementSections(yearly ? company.annual : company.quarterly, yearly);
  if (sections.length === 0) return null;
  const currency = company.currency ? CURRENCY_WORDS[company.currency] ?? company.currency : "the reporting currency";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Amounts in {scale.name} {currency}, except per share.</p>
        {both && (
          <div role="group" aria-label="Accounts by" className={segmentTrack}>
            <Segment group={group} selected={yearly} onClick={() => setYearly(true)}>Yearly</Segment>
            <Segment group={group} selected={!yearly} onClick={() => setYearly(false)}>Quarterly</Segment>
          </div>
        )}
      </div>
      <Card tabIndex={0} role="region" aria-label={`Accounts of ${name}`} className="mt-3 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">{name}, {yearly ? "yearly" : "quarterly"} accounts, newest first</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="sticky left-0 bg-muted px-3 py-2.5 text-left font-medium sm:px-4">{yearly ? "Year to" : "Period to"}</th>
              {ends.map((end) => <th key={end} scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-medium sm:px-4">{endLabel(end)}</th>)}
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <Fragment key={s.title}>
                {s.lines.length > 1 && <tr className="border-t"><th scope="colgroup" colSpan={ends.length + 1} className="px-3 pb-1 pt-4 text-left text-xs font-semibold text-muted-foreground sm:px-4">{s.title}</th></tr>}
                {s.lines.map((line) => (
                  <tr key={line.label} className="border-t">
                    <th scope="row" className="sticky left-0 max-w-36 bg-card px-3 py-2 text-left font-normal sm:max-w-none sm:px-4">{line.label}</th>
                    {line.values.map((v, i) => <td key={ends[i]} className={`whitespace-nowrap px-3 py-2 text-right tabular-nums sm:px-4 ${line.tones?.[i] ?? ""}`}>{v}</td>)}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
