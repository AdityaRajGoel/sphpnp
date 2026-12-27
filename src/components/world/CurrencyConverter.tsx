import { useId, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useLiveRates } from "@/hooks/use-live-rates";
import { CURRENCIES, convert, money } from "@/lib/market-pages";
import { istDateTime } from "@/lib/market-movers";
import CurrencySelect from "./CurrencySelect";

const nameOf = (code: string) => CURRENCIES.find((c) => c.code === code)?.name ?? code;
/** Everyday amounts for the small table; the larger ones suit currencies worth a paisa or two. */
const AMOUNTS = [1, 10, 100, 500, 1_000, 10_000];
/** Longer than any amount a person types, short of where the figures lose their paise. */
const MAX_DIGITS = 13;

/** "1,00,000" and "1 000" are typed amounts too; anything else is null. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(clean) || clean.length > MAX_DIGITS) return null;
  return Number(clean);
}

/** A conversion is as old as the older of its two rates. */
const olderOf = (a: string | null | undefined, b: string | null | undefined) => [a, b].filter((t): t is string => !!t).sort()[0] ?? null;

/** Converts an amount between two currencies at live market rates. */
export default function CurrencyConverter({ from: startFrom = "USD", to: startTo = "INR" }: { from?: string; to?: string }) {
  const id = useId();
  const [text, setText] = useState("1");
  const [from, setFrom] = useState(startFrom);
  const [to, setTo] = useState(startTo);
  const live = useLiveRates();
  const rates = live.data?.rates;
  const amount = parseAmount(text);
  const result = amount === null ? null : convert(amount, from, to, rates);
  const one = convert(1, from, to, rates);
  const back = convert(1, to, from, rates);
  const quoted = istDateTime(olderOf(rates?.[from]?.at, rates?.[to]?.at));

  return (
    <Card className="p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto_minmax(0,1.4fr)] sm:items-end">
        <label htmlFor={`${id}-amount`} className="block text-sm">
          <span className="text-muted-foreground">Amount</span>
          <Input id={`${id}-amount`} inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={text !== "" && amount === null} aria-describedby={`${id}-result`} className="mt-1 h-11 rounded-md tabular-nums md:h-9" />
        </label>
        <CurrencySelect id={`${id}-from`} label="From" value={from} onChange={setFrom} className="sm:flex-col sm:items-stretch sm:gap-1" />
        <Button type="button" variant="outline" size="icon" aria-label="Swap the currencies" className="h-11 w-11 justify-self-center max-sm:rotate-90 md:h-9 md:w-9" onClick={() => { setFrom(to); setTo(from); }}>
          <ArrowLeftRight className="h-4 w-4" aria-hidden />
        </Button>
        <CurrencySelect id={`${id}-to`} label="To" value={to} onChange={setTo} className="sm:flex-col sm:items-stretch sm:gap-1" />
      </div>

      <div id={`${id}-result`} className="mt-4 min-h-[4.75rem]" aria-live="polite">
        {live.isError && !rates ? (
          <p className="text-sm text-muted-foreground">Live rates could not be loaded. They are tried again every minute.</p>
        ) : amount === null ? (
          <p className="text-sm text-muted-foreground">Enter an amount in numbers, such as 2500 or 99.50.</p>
        ) : result === null || one === null || back === null ? (
          <p className="text-sm text-muted-foreground">{rates ? "No rate for this pair right now." : "Loading live rates…"}</p>
        ) : (
          <>
            <p className="text-2xl font-bold tabular-nums">{money(result, to)}</p>
            <p className="mt-1 text-sm tabular-nums text-muted-foreground">
              1 {from} = {money(one, to)} · 1 {to} = {money(back, from)}
              {quoted && <span className="block text-xs">Market rate at {quoted}</span>}
            </p>
          </>
        )}
      </div>

      {one !== null && (
        <table className="mt-4 w-full text-sm">
          <caption className="pb-2 text-left text-xs text-muted-foreground">{nameOf(from)} to {nameOf(to)}</caption>
          <tbody className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
            {AMOUNTS.map((n) => (
              <tr key={n} className="flex items-baseline justify-between border-t py-1.5">
                <th scope="row" className="text-left font-normal tabular-nums text-muted-foreground">{n.toLocaleString("en-US")} {from}</th>
                <td className="text-right font-medium tabular-nums">{money(n * one, to)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-xs text-muted-foreground">These are market rates between banks. A bank, card or money changer adds its own margin, so what you pay will differ.</p>
    </Card>
  );
}
