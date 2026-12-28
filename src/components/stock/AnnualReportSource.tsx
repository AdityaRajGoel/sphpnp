import type { ReactNode } from "react";
import { fiscalYear, type AnnualFacts } from "@/lib/annual-report";
import { webHref } from "@/lib/stock-disclosures";

/** The line under figures read from a company's annual report, with the report itself. */
export default function AnnualReportSource({ report, children }: { report: AnnualFacts; children?: ReactNode }) {
  const href = webHref(report.document_url);
  const name = `${fiscalYear(report.fiscal_year)} annual report`;
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      {children} From the company's{" "}
      {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{name}</a> : name}.
    </p>
  );
}
