import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { GROUPS, getAvailable, getSeries, nameOf } from "@/lib/moves-together-data";
import type { Years } from "@/lib/moves-together";
import PairFigures from "./PairFigures";

const HOUR = 60 * 60_000;

function Choice({ label, value, available, onChange }: { label: string; value: string; available: Set<string> | undefined; onChange: (symbol: string) => void }) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 block min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base font-medium">
        {!available?.has(value) && <option value={value}>{nameOf(value)}</option>}
        {GROUPS.map((group) => {
          const assets = group.assets.filter((a) => available?.has(a.symbol));
          return assets.length > 0 ? <optgroup key={group.label} label={group.label}>{assets.map((a) => <option key={a.symbol} value={a.symbol}>{a.name}</option>)}</optgroup> : null;
        })}
      </select>
    </label>
  );
}

function Result({ a, b, years }: { a: string; b: string; years: Years }) {
  const query = useQuery({ queryKey: ["moves-pair", a, b], queryFn: () => getSeries([a, b]), staleTime: HOUR, retry: 1, enabled: a !== b });
  if (a === b) return <Card className="p-6 text-sm text-muted-foreground">Choose two different things.</Card>;
  if (query.isLoading) return <Skeleton className="h-[52rem] w-full" />;
  if (!query.data) return <Card className="p-6 text-sm text-muted-foreground">The two could not be loaded. Please try again in a few minutes.</Card>;
  const [first, second] = [a, b].map((symbol) => ({ symbol, name: nameOf(symbol), ...query.data.get(symbol)! }));
  const missing = [first, second].find((s) => s.series.size === 0);
  if (missing) return <Card className="p-6 text-sm text-muted-foreground"><span>{missing.name}</span>: <span>no monthly history is stored for it yet.</span></Card>;
  return (
    <>
      <PairFigures a={first} b={second} years={years} />
      <ul className="mt-2 flex flex-wrap gap-x-5 text-xs text-muted-foreground">
        {[first, second].filter((s) => s.asOf).map((s) => <li key={s.symbol}><span>{s.name}</span>: <span>{`prices up to ${shortDate(s.asOf!)}`}</span></li>)}
      </ul>
    </>
  );
}

export default function PickTwo({ a, b, years, onChoose }: { a: string; b: string; years: Years; onChoose: (side: "a" | "b", symbol: string) => void }) {
  const available = useQuery({ queryKey: ["moves-available"], queryFn: getAvailable, staleTime: HOUR, retry: 1 });
  return (
    <section id="pick" aria-labelledby="pick-title" className="mt-12 scroll-mt-28">
      <SectionHeading id="pick-title" title="Pick any two" subtitle="Indices, currencies, commodities, coins and large companies." />
      <div className="my-4 grid gap-3 sm:grid-cols-2">
        <Choice label="First" value={a} available={available.data} onChange={(s) => onChoose("a", s)} />
        <Choice label="Second" value={b} available={available.data} onChange={(s) => onChoose("b", s)} />
      </div>
      <div className="min-h-[52rem]"><Result a={a} b={b} years={years} /></div>
    </section>
  );
}
