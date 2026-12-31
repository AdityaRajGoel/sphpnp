import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { shortDate } from "@/lib/market-data";
import { decimals, dollars, getUsListings, type UsListing } from "@/lib/market-extras";

const SHOWN = 10;

function Listings({ title, rows }: { title: string; rows: UsListing[] }) {
  if (rows.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 text-base font-semibold">{title}</h3>
      <FactsTable stack caption={title} head="Company" columns={["Prospectus", "Exchange", "Price", "Size of the offer"]} limit={SHOWN}
        rows={rows.map((l) => ({
          key: String(l.cik),
          name: <><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-secondary">{l.name}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-label="(opens in a new tab)" /></a>{l.symbol && <span className="ml-2 text-xs text-muted-foreground">{l.symbol}</span>}</>,
          cells: [shortDate(l.date), l.exchange ?? "—", l.price === null ? "—" : `$${decimals(l.price)}`, l.size === null ? "—" : dollars(l.size)],
        }))} />
    </div>
  );
}

/** Companies that came to a US exchange in the past three months, from their papers at the regulator. */
export default function UsListings() {
  const { data, isLoading, isError } = useQuery({ queryKey: ["us-listings"], queryFn: getUsListings, staleTime: 60 * 60_000, retry: 1 });
  if (!isLoading && !isError && !data) return null;
  const shells = data?.listings.filter((l) => l.shell) ?? [];
  return (
    <section aria-labelledby="us-listings" className="mt-12 scroll-mt-28">
      <SectionHeading id="us-listings" title="New US listings" subtitle="Companies that came to a US exchange in the past three months, newest first." />
      {!data ? <div className="mt-4"><ReportNotice loading={isLoading} /></div> : (
        <div className="mt-4 space-y-6 [&>*]:min-w-0">
          <Listings title="Companies" rows={data.listings.filter((l) => !l.shell)} />
          {shells.length > 0 && (
            <div>
              <Listings title="Blank-cheque companies" rows={shells} />
              <p className="mt-2 text-xs text-muted-foreground">These have no business of their own yet. They raise money first and look for a company to buy later.</p>
            </div>
          )}
          <p className="max-w-3xl text-xs text-muted-foreground">From final prospectuses at the US Securities and Exchange Commission whose shares an exchange has approved, filed up to {shortDate(data.until)}. The date is the one on the prospectus, or the day it was filed when we cannot read one; trading usually starts within a day or two. A company that moves up from a smaller market, or lists a new kind of share, can appear too. A few that list without such a prospectus are missing. A dash means we could not read the figure from the cover. Market data, not investment advice.</p>
        </div>
      )}
    </section>
  );
}
