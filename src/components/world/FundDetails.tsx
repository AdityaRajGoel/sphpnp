import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import Figures from "@/components/world/Figures";
import { fundFigures, holdingPath } from "@/lib/world-funds";
import type { Fund } from "@/lib/world-instruments";
import { plain } from "@/lib/world-instruments";
import { sectorHref, sectorName, stockHref, stocksBySymbol } from "@/lib/world-stocks";

type Part = { name: string; pct: number; to: string | null };

function PartTable({ title, parts, note }: { title: string; parts: Part[]; note: string }) {
  return (
    <Card className="self-start p-0">
      <table className="w-full text-sm">
        <caption className="px-4 pb-1 pt-4 text-left"><span className="block font-semibold">{title}</span><span className="block text-xs text-muted-foreground">{note}</span></caption>
        <thead className="text-muted-foreground"><tr><th scope="col" className="px-4 py-2 text-left font-medium">Name</th><th scope="col" className="px-4 py-2 text-right font-medium">Share of fund</th></tr></thead>
        <tbody>
          {parts.map((p) => (
            <tr key={p.name} className="border-t">
              <th scope="row" className="px-4 py-2 text-left font-normal">
                {p.to ? <Link to={p.to} className="underline-offset-4 hover:text-secondary hover:underline">{p.name}</Link> : p.name}
                <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-secondary" style={{ width: `${Math.min(100, (p.pct / parts[0].pct) * 100)}%` }} /></span>
              </th>
              <td className="whitespace-nowrap px-4 py-2 text-right align-top tabular-nums">{plain(p.pct, "%", 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** What a foreign exchange-traded fund costs and holds. Holdings link to their own pages where we have one. */
export default function FundDetails({ name, fund }: { name: string; fund: Fund }) {
  const elsewhere = fund.holdings.flatMap((h) => (h.symbol && !holdingPath(h.symbol) ? [h.symbol] : []));
  const { data: listed } = useQuery({ queryKey: ["fund-holdings", ...elsewhere], queryFn: () => stocksBySymbol(elsewhere), enabled: elsewhere.length > 0, staleTime: 60 * 60_000 });
  const pathOf = (symbol: string | null): string | null => {
    const found = listed?.find((s) => s.symbol === symbol);
    return symbol === null ? null : holdingPath(symbol) ?? (found ? stockHref(found) : null);
  };
  const together = fund.holdings.reduce((sum, h) => sum + h.pct, 0);
  return (
    <>
      <section aria-labelledby="fund" className="mt-12 scroll-mt-28">
        <SectionHeading id="fund" title="The fund" subtitle="Who runs it, what it charges and how much money is in it." />
        <div className="mt-4"><Figures label={`About ${name}`} figures={fundFigures(fund)} /></div>
      </section>
      {(fund.holdings.length > 0 || fund.sectors.length > 0) && (
        <section aria-labelledby="holdings" className="mt-12 scroll-mt-28">
          <SectionHeading id="holdings" title="What it holds" />
          <div className="mt-4 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            {fund.holdings.length > 0 && <PartTable title="Largest holdings" note={`Together ${plain(together, "%", 0)} of the fund`} parts={fund.holdings.map((h) => ({ name: h.name, pct: h.pct, to: pathOf(h.symbol) }))} />}
            {fund.sectors.length > 0 && <PartTable title="By sector" note="Links go to the sector's companies worldwide" parts={fund.sectors.map(([slug, pct]) => ({ name: sectorName(slug), pct, to: sectorHref(slug) }))} />}
          </div>
        </section>
      )}
    </>
  );
}
