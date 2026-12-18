import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART, EmptyState, SectionHeading, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { contractMonth, mcxContracts, mcxName } from "@/lib/mcx-data";
import { maxPain, mcxOiSeries, mcxOptionChain, mcxPcrBoard, strikeWindow, type ChainRow, type ChainSide, type McxPcr } from "@/lib/mcx-options";
import { shortDate } from "@/lib/market-data";
import { AutoTerm } from "@/components/ui/term";

const WINDOWS = [{ label: "±8 strikes", each: 8 }, { label: "±15 strikes", each: 15 }, { label: "All strikes", each: 0 }] as const;
const tone = (v: number | null) => (v === null || v === 0 ? "text-muted-foreground" : v > 0 ? "text-gain" : "text-destructive");
const lots = (v: number) => v.toLocaleString("en-IN");
const signedLots = (v: number | null) => (v === null ? "—" : `${v > 0 ? "+" : ""}${v.toLocaleString("en-IN")}`);
const price = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const strikeLabel = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const pcrText = (v: number | null) => (v === null ? "—" : v.toFixed(2));
const key = (r: Pick<McxPcr, "symbol" | "expiry">) => `${r.symbol}|${r.expiry}`;

/**
 * MCX commodity options: the put/call ratio by open interest for every commodity and
 * expiry, and, for the one chosen, the option chain (calls and puts side by side around
 * the futures price) with max pain and the futures' open-interest history. End of day,
 * from MCX's bhavcopy; OI and volume are in lots.
 */
export default function McxOptionsSection() {
  const board = useQuery({ queryKey: ["mcx-pcr"], queryFn: mcxPcrBoard, staleTime: 30 * 60_000 });
  const [picked, setPicked] = useState<string | null>(null);
  const [each, setEach] = useState<number>(WINDOWS[0].each);
  const rows = board.data ?? [];
  const selected = rows.find((r) => key(r) === (picked ?? (rows[0] ? key(rows[0]) : ""))) ?? rows[0];
  const day = rows[0]?.trade_date;

  return (
    <section aria-labelledby="mcx-options" className="mt-10">
      <SectionHeading
        id="mcx-options"
        title="MCX options: put/call ratio and option chain"
        subtitle={day ? `End of day ${shortDate(day)}, from MCX's bhavcopy. Put/call ratio is put open interest divided by call open interest; open interest and volume are in lots.` : "End-of-day open interest from MCX's bhavcopy."}
      />
      {board.isLoading ? <Skeleton className="mt-4 h-96 w-full" /> : !selected ? (
        <div className="mt-4"><EmptyState text="Commodity option data fills in after MCX's end-of-day file, each trading night." /></div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[22rem_1fr]">
          <PcrTable rows={rows} selected={selected} onPick={(r) => setPicked(key(r))} />
          <div className="min-w-0 space-y-4">
            <ChainCard pick={selected} each={each} onEach={setEach} />
            <OiHistory symbol={selected.symbol} />
          </div>
        </div>
      )}
    </section>
  );
}

function PcrTable({ rows, selected, onPick }: { rows: McxPcr[]; selected: McxPcr; onPick: (r: McxPcr) => void }) {
  return (
    <Card className="min-w-0 max-h-[40rem] self-start overflow-auto p-0">
      <table className="w-full text-sm">
        <caption className="sr-only">Put/call ratio by open interest, per commodity and expiry</caption>
        <thead className="bg-muted/50 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Commodity</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium"><AutoTerm>PCR</AutoTerm></th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Put OI</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Call OI</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const active = key(r) === key(selected);
            return (
              <tr key={key(r)} className={`border-t transition-colors ${active ? "bg-secondary/[0.06]" : "hover:bg-muted/40"}`}>
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  <button type="button" onClick={() => onPick(r)} aria-pressed={active} className="rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary">
                    <span className="block font-medium">{mcxName(r.symbol)}</span>
                    <span className="block text-xs text-muted-foreground">{contractMonth(r.expiry)}</span>
                  </button>
                </th>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{pcrText(r.pcr)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{lots(r.put_oi)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{lots(r.call_oi)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function ChainCard({ pick, each, onEach }: { pick: McxPcr; each: number; onEach: (n: number) => void }) {
  const chain = useQuery({ queryKey: ["mcx-chain", pick.symbol, pick.expiry, pick.trade_date], queryFn: () => mcxOptionChain(pick.symbol, pick.expiry, pick.trade_date), staleTime: 30 * 60_000 });
  const futures = useQuery({ queryKey: ["mcx-contracts", pick.symbol, pick.trade_date], queryFn: () => mcxContracts(pick.symbol, pick.trade_date), staleTime: 30 * 60_000 });
  // The future the option settles against: the first contract expiring on or after the option.
  const reference = (futures.data ?? []).find((c) => c.expiry >= pick.expiry) ?? futures.data?.at(-1) ?? null;
  const rows = chain.data?.rows ?? [];
  const shown = strikeWindow(rows, reference?.close ?? null, each);
  const pain = maxPain(rows);
  const maxOi = Math.max(1, ...shown.flatMap((r) => [r.call?.oi ?? 0, r.put?.oi ?? 0]));
  const nearest = reference && shown.length ? shown.reduce((a, b) => (Math.abs(b.strike - reference.close) < Math.abs(a.strike - reference.close) ? b : a)).strike : null;

  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[1.0625rem] font-semibold tracking-[-0.01em]">{mcxName(pick.symbol)} option chain, {contractMonth(pick.expiry)} expiry</h3>
          <p className="mt-1 text-xs text-muted-foreground">As on {shortDate(pick.trade_date)} close. Premiums in rupees per MCX unit.</p>
        </div>
        <label className="text-xs text-muted-foreground">
          <span className="sr-only">Strikes shown</span>
          <select value={each} onChange={(e) => onEach(Number(e.target.value))} className="rounded-md border bg-background px-2 py-1.5 text-sm text-foreground">
            {WINDOWS.map((w) => <option key={w.label} value={w.each}>{w.label}</option>)}
          </select>
        </label>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
        <Fact label="PCR (OI)" value={pcrText(pick.pcr)} />
        <Fact label="Max pain" value={pain === null ? "—" : strikeLabel(pain)} />
        <Fact label={reference ? `Futures ${contractMonth(reference.expiry)}` : "Futures"} value={reference ? price(reference.close) : "—"} />
      </dl>
      {chain.isLoading ? <Skeleton className="mt-4 h-64 w-full" /> : shown.length === 0 ? (
        <div className="mt-4"><EmptyState text="No strikes with open interest or trades for this expiry." /></div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm tabular-nums">
            <caption className="sr-only">Calls on the left, strike in the middle, puts on the right</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th colSpan={4} scope="colgroup" className="bg-secondary/[0.08] px-2 py-1.5 text-center font-semibold text-foreground">Calls</th>
                <th scope="col" rowSpan={2} className="px-2 py-1.5 text-center font-medium"><AutoTerm>Strike</AutoTerm></th>
                <th colSpan={4} scope="colgroup" className="bg-destructive/[0.08] px-2 py-1.5 text-center font-semibold text-foreground">Puts</th>
              </tr>
              <tr>
                {["OI", "OI chg", "Volume", "LTP"].map((h) => <th key={`c${h}`} scope="col" className="px-2 py-1.5 text-right font-medium"><AutoTerm>{h}</AutoTerm></th>)}
                {["LTP", "Volume", "OI chg", "OI"].map((h) => <th key={`p${h}`} scope="col" className="px-2 py-1.5 text-right font-medium"><AutoTerm>{h}</AutoTerm></th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => <ChainLine key={r.strike} row={r} maxOi={maxOi} atTheMoney={r.strike === nearest} />)}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {chain.data?.prevDate ? `OI change is against ${shortDate(chain.data.prevDate)}.` : "OI change appears from the second night of data."} The highlighted strike is nearest the futures price. Open interest and volume are in lots.
      </p>
    </Card>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div><dt className="text-xs text-muted-foreground"><AutoTerm>{label}</AutoTerm></dt><dd className="font-semibold">{value}</dd></div>
);

function Cell({ side, flip, maxOi }: { side: ChainSide | null; flip: boolean; maxOi: number }) {
  const cells = side ? {
    oi: lots(side.oi), chg: signedLots(side.oiChange), vol: lots(side.volume), ltp: price(side.close),
  } : { oi: "—", chg: "—", vol: "—", ltp: "—" };
  const oi = (
    <td key="oi" className="relative px-2 py-1.5 text-right">
      {side && <span aria-hidden className={`absolute inset-y-1 ${flip ? "left-0" : "right-0"} rounded-sm ${flip ? "bg-destructive/15" : "bg-secondary/20"}`} style={{ width: `${(side.oi / maxOi) * 100}%` }} />}
      <span className="relative">{cells.oi}</span>
    </td>
  );
  const chg = <td key="chg" className={`px-2 py-1.5 text-right ${tone(side?.oiChange ?? null)}`}>{cells.chg}</td>;
  const vol = <td key="vol" className="px-2 py-1.5 text-right text-muted-foreground">{cells.vol}</td>;
  const ltp = <td key="ltp" className="px-2 py-1.5 text-right">{cells.ltp}</td>;
  return <>{flip ? [ltp, vol, chg, oi] : [oi, chg, vol, ltp]}</>;
}

function ChainLine({ row, maxOi, atTheMoney }: { row: ChainRow; maxOi: number; atTheMoney: boolean }) {
  return (
    <tr className={`border-t ${atTheMoney ? "bg-muted/60" : ""}`}>
      <Cell side={row.call} flip={false} maxOi={maxOi} />
      <th scope="row" className="px-2 py-1.5 text-center font-semibold">{strikeLabel(row.strike)}</th>
      <Cell side={row.put} flip maxOi={maxOi} />
    </tr>
  );
}

function OiHistory({ symbol }: { symbol: string }) {
  const series = useQuery({ queryKey: ["mcx-oi", symbol], queryFn: () => mcxOiSeries(symbol, new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)), staleTime: 30 * 60_000 });
  const data = series.data ?? [];
  if (series.isLoading) return <Skeleton className="h-56 w-full" />;
  if (data.length < 2) return null;
  const last = data.at(-1)!;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h3 className="text-[1.0625rem] font-semibold tracking-[-0.01em]">{mcxName(symbol)} futures: open interest, one year</h3>
      <p className="mt-1 text-xs text-muted-foreground">All contracts together, in lots. Latest {lots(last.oi)} on {shortDate(last.date)}.</p>
      <div className="mt-3 h-52">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={axisTick} tickFormatter={(d: string) => shortDate(d).replace(/ \d{4}$/, "")} minTickGap={48} tickLine={false} axisLine={false} />
            <YAxis tick={axisTick} tickFormatter={(v: number) => v.toLocaleString("en-IN", { notation: "compact" })} width={52} tickLine={false} axisLine={false} />
            <Tooltip {...tooltipStyle} labelFormatter={(d: string) => shortDate(d)} formatter={(v: number) => [lots(v), "Open interest (lots)"]} />
            <Area dataKey="oi" type="monotone" stroke={CHART.primary} strokeWidth={2} fill={CHART.primary} fillOpacity={0.1} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
