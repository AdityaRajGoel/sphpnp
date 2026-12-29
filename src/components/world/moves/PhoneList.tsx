import { useState } from "react";
import { rankAgainst, type Years } from "@/lib/moves-together";
import type { Asset, Stored } from "@/lib/moves-together-data";
import LinkList from "./LinkList";

/** The grid on a narrow screen: one chosen asset against the rest. */
export default function PhoneList({ assets, data, years, onPick }: { assets: Asset[]; data: ReadonlyMap<string, Stored>; years: Years; onPick: () => void }) {
  const [chosen, setChosen] = useState("GC=F");
  const asset = assets.find((a) => a.symbol === chosen) ?? assets[0];
  const series = new Map(assets.map((a) => [a.symbol, data.get(a.symbol)!.series]));
  const rows = rankAgainst(asset.symbol, series.get(asset.symbol)!, series, years).map((r) => ({ ...r, name: assets.find((a) => a.symbol === r.symbol)!.name }));
  return (
    <div className="space-y-3 lg:hidden">
      <label className="block text-sm">
        <span className="text-muted-foreground">Show how this moved with the others</span>
        <select value={asset.symbol} onChange={(e) => setChosen(e.target.value)} className="mt-1 block min-h-11 w-full rounded-md border border-input bg-background px-3 text-base font-medium">
          {assets.map((a) => <option key={a.symbol} value={a.symbol}>{a.name}</option>)}
        </select>
      </label>
      {rows.length > 0 ? <LinkList of={asset.symbol} rows={rows} years={years} onPick={onPick} /> : <p className="text-sm text-muted-foreground">Fewer than 24 shared months, so there is no figure.</p>}
    </div>
  );
}
