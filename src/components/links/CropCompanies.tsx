import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useStackTable } from "@/hooks/use-stack-table";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { futuresLinks, loadCropGroups, type CropCompany, type CropGroup } from "@/lib/crop-companies";
import { filedDay } from "@/lib/filing-facts";

const STALE_MS = 60 * 60_000;
const SHOWN = 6;
const cell = "px-3 py-2.5 text-right tabular-nums";
const pill = "inline-flex min-h-11 items-center text-sm font-medium text-secondary underline-offset-4 hover:underline";

const Figure = ({ value, day }: { value: string | null; day: string | null }) =>
  value === null ? <span className="text-muted-foreground">Not held</span> : (
    <span>{value}{day && <span className="block text-xs text-muted-foreground">{filedDay(day)}</span>}</span>
  );

function Table({ title, rows }: { title: string; rows: CropCompany[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{title}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            <th scope="col" className={`${cell} font-medium`}>Market value (₹ crore)</th>
            <th scope="col" className={`${cell} font-medium`}>Share price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.symbol} className="border-t hover:bg-muted/30">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                <Link to={linkHref("stock", r.symbol)} translate="no" className="inline-flex min-h-11 items-center underline-offset-2 hover:text-secondary hover:underline md:min-h-0">{shortCompanyName(r.name)}</Link>
                {r.report && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    <a href={r.report} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary md:min-h-0"><span>{`Yearly report to ${filedDay(r.year!)}:`} <span>{r.says}</span></span></a>
                  </span>
                )}
              </th>
              <td className={cell}><Figure value={r.cap === null ? null : Math.round(r.cap).toLocaleString("en-IN")} day={r.capDay} /></td>
              <td className={cell}><Figure value={r.price === null ? null : `₹${r.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`} day={r.priceDay} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Group({ group }: { group: CropGroup }) {
  const [all, setAll] = useState(false);
  const rows = all ? group.companies : group.companies.slice(0, SHOWN);
  return (
    <div id={`companies-${group.id}`} className="mt-8 scroll-mt-28">
      <h3 className="font-semibold">{group.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{group.how} {`Largest first, ${rows.length} of ${group.companies.length}.`}</p>
      <p className="flex flex-wrap gap-x-5">
        {group.world && <Link to="/global-markets/commodities/farm-supply" className={pill}>World crop figures</Link>}
        {futuresLinks(group).map((f) => <Link key={f.href} to={f.href} className={pill}>{f.label}</Link>)}
      </p>
      <Table title={group.title} rows={rows} />
      {group.companies.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className={pill}>
          {all ? "Show fewer" : `Show all ${group.companies.length} companies`}
        </button>
      )}
    </div>
  );
}

/** On the mandi prices page: listed companies that work with a crop. Who is in the line, not what a price does. */
export default function CropCompanies() {
  const { data, isLoading, isError } = useQuery({ queryKey: ["crop-companies"], queryFn: loadCropGroups, staleTime: STALE_MS });
  if (!isLoading && !isError && !data?.length) return null;
  return (
    <section aria-labelledby="crop-companies" className="mt-12 scroll-mt-28">
      <SectionHeader compact id="crop-companies" title="Listed companies by crop" description="Companies that work with a crop. This list does not say that a mandi price moves any share price. Not investment advice." />
      {isLoading ? <Skeleton className="mt-6 h-[120rem] w-full md:h-[110rem]" /> : isError ? <Card className="mt-6 p-6 text-sm text-muted-foreground">The companies could not be loaded. Please try again in a few minutes.</Card> : (
        <>
          {data!.map((g) => <Group key={g.id} group={g} />)}
          <p className="mt-3 text-xs text-muted-foreground">Sources: BSE's industry classification and each company's yearly report filed at NSE. Prices are closing prices. Each figure shows its own date.</p>
        </>
      )}
    </section>
  );
}
