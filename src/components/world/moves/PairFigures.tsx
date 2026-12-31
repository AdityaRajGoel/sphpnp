import { Card } from "@/components/ui/card";
import Figures from "@/components/world/Figures";
import LakhGrowth from "@/components/world/LakhGrowth";
import { useStackTable } from "@/hooks/use-stack-table";
import { signed, signedTone } from "@/lib/world-instruments";
import { correlationOf, extremes, figure, fromMonth, linkWords, monthLabel, moveCounts, pairMoves, toGrowth, type Move, type Series, type Years } from "@/lib/moves-together";

export type Side = { name: string; series: Series };

function ExtremeTable({ a, b, moves }: { a: Side; b: Side; moves: Move[] }) {
  const ref = useStackTable();
  const [ea, eb] = [extremes(moves, "a")!, extremes(moves, "b")!];
  const rows = [
    { label: "Best month", of: a.name, move: ea.best }, { label: "Worst month", of: a.name, move: ea.worst },
    { label: "Best month", of: b.name, move: eb.best }, { label: "Worst month", of: b.name, move: eb.worst },
  ];
  const cell = (value: number) => <td className={`px-3 py-2 text-right tabular-nums ${signedTone(value * 100)}`}>{signed(value * 100)}</td>;
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">The best and worst month of each, with what the other did that month, in rupees</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Month</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium"><span>{a.name}</span></th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium"><span>{b.name}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.label}-${r.of}`} className="border-t">
              <th scope="row" className="px-4 py-2 text-left font-normal">
                <span className="font-medium"><span>{r.label}</span> <span>for</span> <span>{r.of}</span></span>
                <span className="block text-xs text-muted-foreground">{monthLabel(r.move.month)}</span>
              </th>
              {cell(r.move.a)}{cell(r.move.b)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Everything the two monthly series say about each other over the chosen years. */
export default function PairFigures({ a, b, years }: { a: Side; b: Side; years: Years }) {
  const moves = pairMoves(a.series, b.series, years);
  const link = correlationOf(moves);
  if (!link) return <Card className="p-6 text-sm text-muted-foreground">{`These two share ${moves.length} months of moves. At least 24 are needed for a figure.`}</Card>;
  const counts = moveCounts(moves);
  const lines = [a, b].flatMap((side) => {
    const growth = toGrowth(fromMonth(side.series, link.from));
    return growth ? [{ name: side.name, growth }] : [];
  });
  return (
    <div className="space-y-4">
      <Figures label="How the two moved" figures={[
        { label: "Correlation", value: figure(link.correlation), note: linkWords(link.correlation) },
        { label: "Months both rose", value: String(counts.rose) },
        { label: "Months both fell", value: String(counts.fell) },
        { label: "Months they moved apart", value: String(counts.apart), note: counts.flat > 0 ? `In ${counts.flat} more, one did not change` : undefined },
      ]} />
      <p className="text-sm text-muted-foreground">{`${link.months} months of moves, ${monthLabel(link.from)} to ${monthLabel(link.to)}, counted in rupees. The latest month may not be over.`}</p>
      <ExtremeTable a={a} b={b} moves={moves} />
      <LakhGrowth lines={lines} />
    </div>
  );
}
