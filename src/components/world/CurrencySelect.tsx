import { CURRENCIES, LOCAL } from "@/lib/market-pages";

type Props = { id: string; label: string; value: string; onChange: (code: string) => void; /** Adds "Local currency" as the first choice. */ withLocal?: boolean; className?: string };

/** One currency picker for the converter and the "show prices in" choice. */
export default function CurrencySelect({ id, label, value, onChange, withLocal = false, className = "" }: Props) {
  return (
    <label htmlFor={id} className={`flex min-w-0 items-center gap-2 text-sm ${className}`}>
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 min-w-0 grow rounded-md border border-input bg-background px-2 text-sm font-medium md:h-9">
        {withLocal && <option value={LOCAL}>Local currency</option>}
        {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
      </select>
    </label>
  );
}
