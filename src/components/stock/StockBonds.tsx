import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import BondRatings from "@/components/bonds/BondRatings";
import { Card } from "@/components/ui/card";
import MobileSection from "@/components/mobile/MobileSection";
import SectionHeader from "@/components/ui/section-header";
import { useStackTable } from "@/hooks/use-stack-table";
import { loadOwnBonds, type OwnBonds } from "@/lib/bond-company";
import { bondName, per100 } from "@/lib/bonds";
import { istToday, shortDate } from "@/lib/market-data";
import { bondSearchPath } from "../../../supabase/functions/_shared/site-index";

const SHOWN = 5;
const STALE_MS = 30 * 60_000;
let warned = false;

async function read(symbol: string): Promise<OwnBonds | null> {
  try {
    return await loadOwnBonds(symbol, istToday(), SHOWN);
  } catch (error) {
    if (!warned) console.warn("Listed bonds could not be read:", error);
    warned = true;
    return null;
  }
}

const rupee = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Table({ data }: { data: OwnBonds }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Listed bonds, the most recently traded first</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Bond</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Matures</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Last price (₹)</th>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Rating</th>
          </tr>
        </thead>
        <tbody>
          {data.shown.map((b) => {
            const each = per100(b);
            return (
              <tr key={b.isin} className="border-t align-top">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">
                  <span translate="no">{bondName(b)}</span>
                  <span translate="no" className="block text-xs text-muted-foreground">{b.symbol}</span>
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{b.matures_on ? shortDate(b.matures_on) : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">
                  {b.price === null ? <span className="text-muted-foreground">No trade yet</span> : <span className="font-semibold">{rupee(b.price)}</span>}
                  {b.price !== null && each !== null && <span className="block text-xs text-muted-foreground">{rupee(each)} per ₹100 owed</span>}
                  {b.traded_on && <span className="block text-xs text-muted-foreground">{shortDate(b.traded_on)}</span>}
                </td>
                <td className="stack-wide px-4 py-2.5 text-xs text-muted-foreground"><BondRatings ratings={data.ratings.get(b.isin)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** A company's or trust's own bonds listed on NSE. Renders nothing when it has none or they cannot be read. Folds on phones with `fold`. */
export default function StockBonds({ symbol, className, fold }: { symbol: string; className?: string; fold?: boolean }) {
  const { data } = useQuery({ queryKey: ["own-bonds", symbol], queryFn: () => read(symbol), staleTime: STALE_MS, enabled: !!symbol });
  if (!data) return null;
  const who = data.isTrust ? "trust" : "company";
  const count = data.total === 1 ? `1 bond of this ${who} is listed on NSE.` : `${data.total.toLocaleString("en-IN")} bonds of this ${who} are listed on NSE.`;
  const block = (
    <section aria-labelledby="bonds-heading" className={className}>
      <SectionHeader compact id="bonds-heading" title="Listed bonds" className="mb-4"
        description={data.total > data.shown.length ? `${count} ${data.shown.length} are shown: the most recently traded, then the latest to mature.` : count} />
      <Table data={data} />
      {data.shared.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          <span>NSE files these under a name that also matches another listed company, and its list does not say which company owes each bond:</span>{" "}
          <span translate="no">{data.shared.join(", ")}</span>
        </p>
      )}
      {data.total > data.shown.length && (
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
          {data.issuers.map((issuer) => (
            <Link key={issuer} to={bondSearchPath(issuer)} className="inline-flex min-h-11 items-center font-semibold text-secondary hover:underline md:min-h-0">
              <span>All bonds of</span>&nbsp;<span translate="no">{issuer}</span>
            </Link>
          ))}
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Bonds and prices from NSE. A price is the last trade we recorded and includes the interest built up. Ratings are those the agencies filed with NSE, on the dates shown. For information only, not investment advice.
      </p>
    </section>
  );
  return fold ? <MobileSection id="bonds" title="Listed bonds" summary={count}>{block}</MobileSection> : block;
}
