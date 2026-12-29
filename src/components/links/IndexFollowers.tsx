import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { useStackTable } from "@/hooks/use-stack-table";
import { etfName, etfPath, loadEtfs } from "@/lib/etf-page";
import { pageOf } from "@/lib/fund-page";
import { etfsOnIndex, fundsOnIndex, loadIndexFunds } from "@/lib/index-followers";
import { cleanFundName } from "@/lib/mutual-funds";

const SHOWN = 8;
const STALE_MS = 60 * 60_000;
const head = "px-3 py-2.5 text-left font-medium";
const price = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Row = { key: string; name: string; to: string; house: string | null; price?: number };

function Followers({ caption, rows, priced }: { caption: string; rows: Row[]; priced?: boolean }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">{caption}</th>
            <th scope="col" className={head}>Fund house</th>
            {priced && <th scope="col" className="px-3 py-2.5 text-right font-medium">Price on NSE</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t hover:bg-muted/30">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                <Link to={r.to} translate="no" className="underline-offset-2 hover:text-secondary hover:underline">{r.name}</Link>
              </th>
              {/* Every name starts with its fund house, so a phone leaves the column out. */}
              <td className="px-3 py-2.5 text-muted-foreground max-md:!hidden" translate="no">{r.house ?? "—"}</td>
              {priced && <td className="px-3 py-2.5 text-right tabular-nums">{price(r.price!)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** On an index's page: the ETFs and index funds whose stated index is this one. */
export default function IndexFollowers({ indexName, title }: { indexName: string; title: string }) {
  const etfs = useQuery({ queryKey: ["nse-etfs"], queryFn: loadEtfs, staleTime: STALE_MS });
  const funds = useQuery({ queryKey: ["mf-index-funds"], queryFn: loadIndexFunds, staleTime: STALE_MS });
  const onEtfs = etfsOnIndex(etfs.data ?? [], indexName);
  const onFunds = fundsOnIndex(funds.data ?? [], indexName);
  if (onEtfs.length === 0 && onFunds.length === 0) return null;
  const more = onFunds.length - SHOWN;

  return (
    <section aria-labelledby="followers" className="mt-8">
      <SectionHeader compact id="followers" title="ETFs and index funds that follow it" className="mb-3"
        description={`Funds whose stated index is the ${title}. ETFs are bought on the exchange, the most traded first; index funds from the fund house, in alphabetical order.`} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {onEtfs.length > 0 && (
          <div className="min-w-0">
            <Followers caption="ETF" priced rows={onEtfs.slice(0, SHOWN).map((e) => ({ key: e.symbol, name: etfName(e), to: etfPath(e.symbol), house: e.amc, price: e.price }))} />
            {onEtfs.length > SHOWN && (
              <Link to={`${etfPath(onEtfs[0].symbol)}#same`} className="link-arrow mt-2 inline-flex min-h-11 items-center text-sm font-medium text-secondary md:min-h-0">
                {`All ${onEtfs.length} ETFs on the ${title}`}
              </Link>
            )}
          </div>
        )}
        {onFunds.length > 0 && (
          <div className="min-w-0">
            <Followers caption="Index fund" rows={onFunds.slice(0, SHOWN).map((f) => ({ key: f.slug, name: cleanFundName(f.scheme_name), to: pageOf(f), house: f.amc }))} />
            {more > 0 && <p className="mt-2 text-sm text-muted-foreground">{more === 1 ? "1 more index fund follows it." : `${more} more index funds follow it.`}</p>}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Source: NSE's list of ETFs for what each ETF follows; for index funds, the index in the scheme's name in AMFI's daily file. Not investment advice.</p>
    </section>
  );
}
