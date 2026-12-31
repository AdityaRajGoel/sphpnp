import { useId } from "react";
import { Card } from "@/components/ui/card";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { SliderField, inr } from "@/components/calculators/fields";
import { MAX_ASSETS, MAX_YEARS, MIN_AMOUNT, maxAmount, type Choices, type Mode } from "@/lib/past-value";
import { GROUPS, nameOf } from "@/lib/moves-together-data";

const SLOTS = ["First", "Second", "Third"].slice(0, MAX_ASSETS);
const MODES: { value: Mode; label: string }[] = [{ value: "monthly", label: "Every month" }, { value: "once", label: "Once" }];

type AssetProps = { slot: number; chosen: string[]; available: ReadonlySet<string> | undefined; onChange: (assets: string[]) => void };

function AssetSelect({ slot, chosen, available, onChange }: AssetProps) {
  const id = useId();
  const value = chosen[slot] ?? "";
  const pick = (symbol: string) => onChange(SLOTS.map((_, i) => (i === slot ? symbol : chosen[i] ?? "")).filter(Boolean));
  // Until the list of stored series arrives, only the choice already made is offered.
  const offered = (symbol: string) => symbol === value || (!chosen.includes(symbol) && Boolean(available?.has(symbol)));
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">{`${SLOTS[slot]} choice`}</label>
      <select id={id} value={value} onChange={(e) => pick(e.target.value)} className="min-h-11 w-full min-w-0 rounded-md border bg-background px-2.5 text-sm text-foreground">
        {(chosen.length > 1 || !value) && <option value="">None</option>}
        {GROUPS.map((g) => {
          const assets = g.assets.filter((a) => offered(a.symbol));
          return assets.length > 0 && (
            <optgroup key={g.label} label={g.label}>
              {assets.map((a) => <option key={a.symbol} value={a.symbol} translate="no">{nameOf(a.symbol)}</option>)}
            </optgroup>
          );
        })}
      </select>
    </div>
  );
}

type Props = { choices: Choices; available: ReadonlySet<string> | undefined; onChange: (next: Partial<Choices>) => void };

export default function Controls({ choices, available, onChange }: Props) {
  const group = useId();
  const { assets, amount, mode, years } = choices;
  const max = maxAmount(mode);
  return (
    <Card className="min-w-0 space-y-5 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-3">
        {SLOTS.map((name, i) => <AssetSelect key={name} slot={i} chosen={assets} available={available} onChange={(next) => onChange({ assets: next })} />)}
      </div>
      <div role="group" aria-label="How the money goes in" className={segmentTrack}>
        {MODES.map((m) => <Segment key={m.value} group={group} selected={mode === m.value} onClick={() => onChange({ mode: m.value })} className="min-h-11">{m.label}</Segment>)}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <SliderField id="pv-amount" label={mode === "once" ? "Amount put in once" : "Amount every month"} prefix="₹" value={amount}
          min={MIN_AMOUNT} max={max} step={500} onChange={(n) => onChange({ amount: n })} valueText={(n) => inr(n)} minLabel={inr(MIN_AMOUNT)} maxLabel={inr(max)} />
        <SliderField id="pv-years" label="Period (years)" value={years} min={1} max={MAX_YEARS} step={1} onChange={(n) => onChange({ years: Math.round(n) })}
          valueText={(n) => `${n} ${n === 1 ? "year" : "years"}`} minLabel="1 yr" maxLabel="10 yrs" />
      </div>
    </Card>
  );
}
