import { Card } from "@/components/ui/card";
import AnnualReportSource from "@/components/stock/AnnualReportSource";
import { ForeignExchange, SalesByRegion } from "@/components/stock/SalesByRegion";
import { LargeCustomerNote } from "@/components/stock/TradingPartners";
import { fiscalYear, regionShares, type AnnualFacts } from "@/lib/annual-report";
import { shortRupees } from "@/lib/stock-disclosures";

/** Business abroad, large customers and research, from the annual report the company publishes itself. */
export function ReportFigures({ report }: { report: AnnualFacts | null }) {
  if (!report) return null;
  const { foreign_exchange: foreign, customers, research } = report;
  const abroad = Boolean(foreign?.earned || foreign?.spent) || regionShares(report.regions).length > 1;
  if (!abroad && !customers && !research) return null;
  return (
    <section aria-labelledby="report-h">
      <h2 id="report-h" className="mb-3 text-h3">From its annual report</h2>
      <Card className="space-y-4 p-4 md:p-5">
        <ForeignExchange report={report} />
        <SalesByRegion report={report} />
        {customers && <LargeCustomerNote customers={customers} />}
        {research && (
          <div className="border-t border-border pt-4 text-sm first:border-0 first:pt-0">
            <p className="flex items-baseline justify-between gap-4">
              <span>{`Spent on research and development, ${fiscalYear(report.fiscal_year)}`}</span>
              <span className="shrink-0 font-semibold tabular-nums">{shortRupees(research[0])}</span>
            </p>
          </div>
        )}
      </Card>
      <AnnualReportSource report={report} />
    </section>
  );
}
