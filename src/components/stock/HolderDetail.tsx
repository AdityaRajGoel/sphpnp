import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { isPrerender } from "@/lib/prerender";
import { groupLabel, loadHolders, type Holders } from "@/lib/stock-extras";
import { shortDate } from "@/lib/market-data";

const count = (n: number) => n.toLocaleString("en-IN");
/** A group with holders but under 0.005% rounds to nothing; say so rather than print 0.00%. */
const share = (pct: number) => (pct === 0 ? "<0.01%" : `${pct.toFixed(2)}%`);

export const useHolders = (symbol: string) =>
  useQuery({ queryKey: ["holders", symbol], queryFn: () => loadHolders(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });

function Split({ groups }: { groups: NonNullable<Holders["groups"]> }) {
  const shown = groups.filter((g) => g.pct > 0 || g.holders > 0);
  return (
    <table className="mt-3 w-full text-sm">
      <caption className="pb-2 text-left text-xs text-muted-foreground">The public shareholding by group, as a share of the company.</caption>
      <thead>
        <tr className="border-b text-muted-foreground">
          <th scope="col" className="py-2 text-left font-medium">Holder group</th>
          <th scope="col" className="py-2 pl-3 text-right font-medium">Shares held</th>
          <th scope="col" className="py-2 pl-3 text-right font-medium">Holders</th>
        </tr>
      </thead>
      <tbody>
        {shown.map((g) => (
          <tr key={g.key} className="border-b last:border-0">
            <th scope="row" className="py-2 text-left font-normal">{groupLabel(g.key)}</th>
            <td className="py-2 pl-3 text-right tabular-nums">{share(g.pct)}</td>
            <td className="py-2 pl-3 text-right tabular-nums">{count(g.holders)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ForeignLimit({ values }: { values: Holders["foreign"] }) {
  const [now, ...earlier] = values;
  if (!now) return null;
  const oldest = earlier[earlier.length - 1];
  return (
    <div className="mt-4">
      <h4 className="text-sm font-semibold">Foreign ownership limit</h4>
      <p className="mt-1 text-sm">
        On {shortDate(now.date)}, {now.held_pct.toFixed(2)}% of the shares counted against a limit of {now.limit_pct.toFixed(2)}%:
        {" "}{((now.held_pct / now.limit_pct) * 100).toFixed(1)}% of the limit was used.
        {oldest && ` On ${shortDate(oldest.date)} it was ${oldest.held_pct.toFixed(2)}% of the shares.`}
      </p>
    </div>
  );
}

function Named({ named }: { named: Holders["named"] }) {
  if (named.length === 0) return null;
  return (
    <div className="mt-4">
      <h4 className="text-sm font-semibold">Institutions and companies holding 1% or more</h4>
      <p className="mt-1 text-xs text-muted-foreground">Outside the promoter group, as named in the filing. Individuals are not listed.</p>
      <ul className="mt-2 divide-y divide-border text-sm">
        {named.map((h) => (
          <li key={`${h.group}:${h.name}`} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0 break-words">{h.name}<span className="block text-xs text-muted-foreground">{groupLabel(h.group)}</span></span>
            <span className="shrink-0 tabular-nums">{h.pct.toFixed(2)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Who owns the company, in the detail of its newest shareholding filing with NSE. */
export default function HolderDetail({ symbol }: { symbol: string }) {
  const { data } = useHolders(symbol);
  if (!data) return null;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h3 className="text-h3">Who owns it, in full</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {count(data.holders)} shareholders in all{data.public_holders !== null && `, ${count(data.public_holders)} of them public`}, on {shortDate(data.quarter_end)}.
      </p>
      {data.groups && <Split groups={data.groups} />}
      <ForeignLimit values={data.foreign} />
      <Named named={data.named} />
      <p className="mt-3 text-xs text-muted-foreground">From the company&apos;s shareholding filing with NSE for the quarter.</p>
    </Card>
  );
}
