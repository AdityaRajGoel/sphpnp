import { KINDS, KIND_LABEL, type Kind } from "@/lib/market-calendar";

const chip = (on: boolean) => `shrink-0 whitespace-nowrap inline-flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${on ? "border-secondary bg-secondary text-secondary-foreground" : "bg-card hover:border-secondary"}`;

/** Any number of kinds can be on; none on means everything shows. */
export default function FilterChips({ show, onChange }: { show: Kind[]; onChange: (next: Kind[]) => void }) {
  const toggle = (kind: Kind) => onChange(KINDS.filter((k) => (k === kind ? !show.includes(k) : show.includes(k))));
  return (
    <div role="group" aria-label="Show only" className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
      <button type="button" aria-pressed={show.length === 0} className={chip(show.length === 0)} onClick={() => onChange([])}>Everything</button>
      {KINDS.map((k) => <button key={k} type="button" aria-pressed={show.includes(k)} className={chip(show.includes(k))} onClick={() => toggle(k)}>{KIND_LABEL[k]}</button>)}
    </div>
  );
}
