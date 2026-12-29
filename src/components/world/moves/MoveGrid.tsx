import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { figure, linkWords, pairHref, pairLink, type PairLink, type Years } from "@/lib/moves-together";
import type { Asset, Stored } from "@/lib/moves-together-data";
import { shade } from "./shade";

type Shown = { a: Asset; b: Asset; link: PairLink };
type Props = { assets: Asset[]; data: ReadonlyMap<string, Stored>; years: Years; onPick: () => void };

const linkOf = (data: Props["data"], a: Asset, b: Asset, years: Years) => pairLink(data.get(a.symbol)!.series, data.get(b.symbol)!.series, years);

function Cell({ a, b, link, years, onShow, onPick }: { a: Asset; b: Asset; link: PairLink | null; years: Years; onShow: (s: Shown) => void; onPick: () => void }) {
  if (a.symbol === b.symbol) return <span aria-label="The same thing" className="block py-2 text-muted-foreground">·</span>;
  if (!link) return <span className="block py-2 text-muted-foreground"><span aria-hidden>—</span><span className="sr-only">Fewer than 24 shared months</span></span>;
  const show = () => onShow({ a, b, link });
  return (
    <Link to={pairHref(a.symbol, b.symbol, years)} title={linkWords(link.correlation)} onMouseEnter={show} onFocus={show} onClick={onPick}
      className={`flex min-h-11 items-center justify-center rounded text-xs tabular-nums text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ${shade(link.correlation)}`}>
      <span>{figure(link.correlation)}</span><span className="sr-only">{linkWords(link.correlation)}</span>
    </Link>
  );
}

/** The sentence for the cell under the pointer or the keyboard. Its height is held while nothing is chosen. */
function Readout({ shown }: { shown: Shown | null }) {
  return (
    <p className="flex min-h-11 flex-wrap items-center gap-x-2 text-sm" aria-hidden>
      {shown ? (
        <>
          <strong><span>{shown.a.name}</span></strong><span>·</span><strong><span>{shown.b.name}</span></strong>
          <span className="tabular-nums">{figure(shown.link.correlation)}</span>
          <span>{linkWords(shown.link.correlation)}</span>
          <span className="text-muted-foreground">{`${shown.link.months} months of moves`}</span>
        </>
      ) : <span className="text-muted-foreground">Point at a square to read it. Select it to see the two side by side.</span>}
    </p>
  );
}

/** Every asset against every other, for screens wide enough to hold it. */
export default function MoveGrid({ assets, data, years, onPick }: Props) {
  const [shown, setShown] = useState<Shown | null>(null);
  return (
    <div className="hidden lg:block">
      <Readout shown={shown} />
      <Card tabIndex={0} role="region" aria-label="Grid of how assets moved together" className="overflow-x-auto p-2">
        <table className="w-full table-fixed text-center text-sm">
          <caption className="sr-only">{`Correlation of monthly moves in rupees over up to ${years} years`}</caption>
          <thead>
            <tr>
              <th scope="col" className="w-32"><span className="sr-only">Asset</span></th>
              {assets.map((a) => <th key={a.symbol} scope="col" className="break-words px-0.5 pb-2 align-bottom text-xs font-medium"><span>{a.short}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {assets.map((a) => (
              <tr key={a.symbol}>
                <th scope="row" className="pr-2 text-left text-xs font-medium"><span>{a.short}</span></th>
                {assets.map((b) => <td key={b.symbol} className="p-0.5"><Cell a={a} b={b} link={a.symbol === b.symbol ? null : linkOf(data, a, b, years)} years={years} onShow={setShown} onPick={onPick} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
