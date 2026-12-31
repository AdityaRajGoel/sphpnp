import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { figure, linkWords, pairHref, type PairLink, type Years } from "@/lib/moves-together";
import { shade } from "./shade";

export type LinkRow = PairLink & { symbol: string; name: string };

/** One asset's partners, a row each, with the figure, what it means and the months used. */
export default function LinkList({ of, rows, years, onPick }: { of: string; rows: LinkRow[]; years: Years; onPick?: () => void }) {
  return (
    <Card className="divide-y overflow-hidden p-0">
      {rows.map((r) => (
        <Link key={r.symbol} to={pairHref(of, r.symbol, years)} onClick={onPick} className="flex min-h-11 items-center gap-3 px-3 py-2 hover:bg-muted/40">
          <span className={`flex h-9 w-14 shrink-0 items-center justify-center rounded text-xs tabular-nums ${shade(r.correlation)}`}>{figure(r.correlation)}</span>
          <span className="min-w-0 text-sm">
            <span className="block font-medium"><span>{r.name}</span></span>
            <span className="block text-xs text-muted-foreground"><span>{linkWords(r.correlation)}</span> · <span>{`${r.months} months of moves`}</span></span>
          </span>
        </Link>
      ))}
    </Card>
  );
}
