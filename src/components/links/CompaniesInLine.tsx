import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { useStackTable } from "@/hooks/use-stack-table";
import { DAILY_COMMODITIES, type Commodity, type Correlation } from "@/lib/beside-commodity";
import { loadLineCorrelations } from "@/lib/beside-commodity-load";
import { linesFor, loadLineCompanies, type LineCompany } from "@/lib/commodity-companies";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { plainNumber } from "@/lib/format-market";

const STALE_MS = 60 * 60_000;
const cell = "px-3 py-2.5 text-right tabular-nums";

type Column = { commodity: Commodity; links: Record<string, Correlation> | undefined };

function Table({ rows, column }: { rows: LineCompany[]; column: Column | null }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Listed companies in this line</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            <th scope="col" className={`${cell} font-medium`}>Market value (₹ crore)</th>
            <th scope="col" className={`${cell} font-medium`}>P/E</th>
            {column && <th scope="col" className={`${cell} font-medium`}>{`Correlation with ${column.commodity.name}`}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-t hover:bg-muted/30">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                <Link to={linkHref("stock", r.symbol)} translate="no" className="underline-offset-2 hover:text-secondary hover:underline">{shortCompanyName(r.name)}</Link>
                <span className="block text-xs font-normal text-muted-foreground">{r.line}</span>
              </th>
              <td className={cell}>{Math.round(r.cap!).toLocaleString("en-IN")}</td>
              <td className={cell}>{plainNumber(r.pe, 1)}</td>
              {column && <td className={cell}>{!column.links ? "Loading" : column.links[r.symbol]?.value.toFixed(2) ?? "Too little history"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** On a commodity's page: listed companies BSE classifies in that line. A classification, not an effect of the price. */
export default function CompaniesInLine({ symbol }: { symbol: string }) {
  const lines = linesFor(symbol);
  const { data } = useQuery({ queryKey: ["line-companies", ...lines], queryFn: () => loadLineCompanies(lines), staleTime: STALE_MS, enabled: lines.length > 0 });
  const commodity = DAILY_COMMODITIES.find((c) => c.symbol === symbol);
  const symbols = data?.companies.map((c) => c.symbol) ?? [];
  const links = useQuery({
    queryKey: ["line-correlations", symbol, ...symbols],
    queryFn: () => loadLineCorrelations(symbols, commodity!),
    staleTime: STALE_MS,
    enabled: !!commodity && symbols.length > 0,
  });
  if (!data || data.companies.length === 0) return null;
  // A failed read drops the column rather than leaving it "Loading".
  const column = commodity && !links.isError ? { commodity, links: links.data } : null;
  return (
    <section aria-labelledby="in-line" className="mt-12 scroll-mt-28">
      <SectionHeader compact id="in-line" title="Listed companies in this line" className="mb-3"
        description={`Companies that BSE classifies under ${lines.join(", ")}. Largest by market value first, ${data.companies.length} of ${data.total}.`} />
      <Table rows={data.companies} column={column} />
      <p className="mt-2 text-xs text-muted-foreground">Source: BSE's industry classification; market value and P/E at the last close. A line of business, not a view on any company. Not investment advice.</p>
      {column && <p className="mt-1 text-xs text-muted-foreground">{`Correlation of weekly moves over the past year, from -1 to 1: NSE closing prices beside ${column.commodity.source}. It does not show that one moves the other.`}</p>}
    </section>
  );
}
