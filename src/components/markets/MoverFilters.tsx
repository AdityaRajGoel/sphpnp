import { useId, type ReactNode } from "react";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import type { MoverScope } from "@/lib/home-movers";
import { INDEX_NAMES, indexBySlug, indexTitle, listSlug } from "@/lib/market-lists";
import { PERIODS } from "@/lib/periods";
import { NO_FILTER, VALUE_FLOORS, isFiltered, type ListFilter } from "@/lib/mover-filters";

export const SEGMENTS: { id: MoverScope["segment"]; label: string }[] = [
  { id: "all", label: "All stocks" },
  { id: "fno", label: "F&O" },
  { id: "cash", label: "Cash only" },
];
export const CAPS: { id: MoverScope["cap"]; label: string }[] = [
  { id: "all", label: "All caps" },
  { id: "large", label: "Large" },
  { id: "mid", label: "Mid" },
  { id: "small", label: "Small" },
];
export const CAP_NOTE = "Company size ranks market cap across the stocks we track: the largest 100 are large, the next 150 mid, the rest small.";
export const CASH_NOTE = "Cash only means no futures or options trade on the stock.";

const SELECT = "h-11 w-full rounded-md border border-input bg-background px-3 text-sm md:h-9";

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const group = useId();
  return (
    <div role="group" aria-label={label} className={segmentTrack}>
      {options.map((o) => (
        <Segment key={o.id} group={group} selected={value === o.id} onClick={() => onChange(o.id)} className="min-h-11 md:min-h-0">
          {o.label}
        </Segment>
      ))}
    </div>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 max-sm:basis-[calc(50%-0.375rem)]">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

/** Segment, size, index and traded value, above a mover list; the period too where the list can be ranked over one. */
export function MoverFilterBar({ filter, onChange, periods = false }: { filter: ListFilter; onChange: (f: ListFilter) => void; periods?: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-label="Filter the list" className="mb-4 flex flex-wrap items-end gap-3 rounded-surface border bg-card p-3">
      {periods && (
        <div className="max-w-full overflow-x-auto md:basis-full">
          <Segmented label="Period" options={PERIODS} value={filter.period} onChange={(period) => onChange({ ...filter, period })} />
        </div>
      )}
      <Segmented label="Segment" options={SEGMENTS} value={filter.segment} onChange={(segment) => onChange({ ...filter, segment })} />
      <Segmented label="Company size" options={CAPS} value={filter.cap} onChange={(cap) => onChange({ ...filter, cap })} />
      <Field label="Index" htmlFor={`${id}-index`}>
        <select id={`${id}-index`} className={SELECT} value={filter.index ? listSlug(filter.index) : ""} onChange={(e) => onChange({ ...filter, index: indexBySlug(e.target.value) })}>
          <option value="">Any index</option>
          {INDEX_NAMES.map((n) => <option key={n} value={listSlug(n)}>{indexTitle(n)}</option>)}
        </select>
      </Field>
      <Field label="Traded value" htmlFor={`${id}-traded`}>
        <select id={`${id}-traded`} className={SELECT} value={filter.minValueCr} onChange={(e) => onChange({ ...filter, minValueCr: Number(e.target.value) })}>
          <option value={0}>Any value</option>
          {VALUE_FLOORS.map((v) => <option key={v} value={v}>{`₹${v} crore or more`}</option>)}
        </select>
      </Field>
      {isFiltered(filter) && (
        <button type="button" onClick={() => onChange(NO_FILTER)} className="min-h-11 px-2 text-sm font-medium text-secondary underline-offset-4 hover:underline md:min-h-9">
          Clear filters
        </button>
      )}
    </div>
  );
}
