import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import StocksTable, { ListNotice } from "@/components/world/StocksTable";
import type { Market } from "@/lib/market-pages";
import { EMPTY_SCREEN, FILTER_FIELDS, PAGE_SIZE, PRESETS, STOCK_MARKETS_LISTED, WORLD_SECTORS, limitText, listStocks, readScreen, screenQuery, sectorName, writeScreen, type FilterField, type NumberColumn, type Screen, type StockColumn } from "@/lib/world-stocks";

const TYPING_MS = 400;
const HOUR = 60 * 60_000;
type View = "overview" | "valuation" | "business";
const VIEWS: Record<View, { label: string; columns: StockColumn[] }> = {
  overview: { label: "Overview", columns: ["price", "day", "year", "cap", "pe", "yield"] },
  valuation: { label: "Valuation", columns: ["cap", "pe", "pb", "yield", "high", "low"] },
  business: { label: "Business", columns: ["cap", "growth", "margin", "roe", "debt", "results"] },
};
/** Smaller is the more telling end of these, so a first tap sorts them upwards. */
const LOW_FIRST = new Set<NumberColumn>(["pe", "pb", "debt_equity", "off_low"]);

const asNumber = (text: string): number | undefined => (text.trim() === "" || !Number.isFinite(Number(text)) ? undefined : Number(text));
const sameText = (a: string, b: string): boolean => a.trim() === b.trim();
/** "0." and "-0" are on their way to being something else, so 0 coming back must not replace them. */
const sameNumber = (a: string, b: string): boolean => (asNumber(a) ?? null) === (asNumber(b) ?? null) && (asNumber(a) !== undefined || sameText(a, b));

/** A box that reports what was typed once the typing stops, and follows a change made elsewhere. */
function DelayedInput({ value, onCommit, same = sameText, ...props }: { value: string; onCommit: (value: string) => void; same?: (a: string, b: string) => boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [text, setText] = useState(value);
  useEffect(() => setText((typed) => (same(typed, value) ? typed : value)), [value, same]);
  useEffect(() => {
    if (same(text, value)) return;
    const timer = setTimeout(() => onCommit(text), TYPING_MS);
    return () => clearTimeout(timer);
    // Only what is typed starts the wait: `onCommit` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return <Input {...props} value={text} onChange={(e) => setText(e.target.value)} />;
}

function RangeField({ field, limit, onChange }: { field: FilterField; limit: { min?: number; max?: number } | undefined; onChange: (limit: { min?: number; max?: number }) => void }) {
  const unit = field.unit === "$bn" ? "$ billion" : field.unit;
  return (
    <fieldset>
      <legend className="text-sm font-medium" title={field.hint}>{field.label}{unit && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{unit}</span>}</legend>
      <div className="mt-1.5 flex items-center gap-2">
        <DelayedInput same={sameNumber} inputMode="decimal" aria-label={`${field.label}, from`} placeholder="from" value={String(limit?.min ?? "")} onCommit={(t) => onChange({ ...limit, min: asNumber(t) })} className="h-11 md:h-9" />
        <DelayedInput same={sameNumber} inputMode="decimal" aria-label={`${field.label}, to`} placeholder="to" value={String(limit?.max ?? "")} onCommit={(t) => onChange({ ...limit, max: asNumber(t) })} className="h-11 md:h-9" />
      </div>
    </fieldset>
  );
}

function Choice({ id, label, value, onChange, all, options }: { id: string; label: string; value: string; onChange: (value: string) => void; all: string; options: { value: string; label: string }[] }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1.5 h-11 w-full rounded-md border border-input bg-background px-2 text-sm md:h-9">
        <option value="">{all}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

const chip = "inline-flex min-h-11 items-center gap-1.5 rounded-md border bg-card px-3 text-sm transition-colors hover:border-secondary md:min-h-9";

/** What is being filtered on, each with a cross to drop it. */
function ActiveFilters({ screen, fixedMarket, change }: { screen: Screen; fixedMarket: boolean; change: (patch: Partial<Screen>) => void }) {
  const without = (key: string) => Object.fromEntries(Object.entries(screen.limits).filter(([k]) => k !== key));
  const active = [
    ...(screen.search ? [{ key: "q", text: `“${screen.search}”`, drop: { search: "" } }] : []),
    ...(screen.market && !fixedMarket ? [{ key: "market", text: STOCK_MARKETS_LISTED.find((m) => m.slug === screen.market)?.label ?? screen.market, drop: { market: "" } }] : []),
    ...(screen.sector ? [{ key: "sector", text: sectorName(screen.sector), drop: { sector: "" } }] : []),
    ...FILTER_FIELDS.flatMap((f) => (screen.limits[f.key] ? [{ key: f.key, text: limitText(f, screen.limits[f.key]), drop: { limits: without(f.key) } }] : [])),
  ];
  if (active.length === 0) return null;
  return (
    <ul aria-label="Filters in use" className="mb-4 flex flex-wrap gap-2">
      {active.map((a) => (
        <li key={a.key}><button type="button" onClick={() => change(a.drop)} className={chip}><span className="sr-only">Remove </span>{a.text}<X className="h-3.5 w-3.5 text-muted-foreground" aria-hidden /></button></li>
      ))}
      <li><button type="button" onClick={() => change({ ...EMPTY_SCREEN, market: fixedMarket ? screen.market : "" })} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-secondary underline-offset-4 hover:underline md:min-h-9">Clear all</button></li>
    </ul>
  );
}

function Pages({ page, total, to }: { page: number; total: number; to: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (last === 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3">
      {page > 1 ? <Button asChild variant="outline" size="sm"><Link rel="prev" to={to(page - 1)}>Previous</Link></Button> : <span />}
      <span className="text-sm text-muted-foreground">Page {page.toLocaleString("en-IN")} of {last.toLocaleString("en-IN")}</span>
      {page < last ? <Button asChild variant="outline" size="sm"><Link rel="next" to={to(page + 1)}>Next</Link></Button> : <span />}
    </nav>
  );
}

/** Filters over every listed company, or one country's. Every choice is in the address, so a screen can be shared or saved. */
export default function StockScreener({ market }: { market: Market | null }) {
  const id = useId();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<View>("overview");
  const [open, setOpen] = useState(false);
  const read = readScreen(params);
  const screen = market ? { ...read, market: market.slug } : read;
  const address = (next: Screen) => writeScreen(market ? { ...next, market: "" } : next);
  const change = (patch: Partial<Screen>) => setParams(address({ ...screen, page: 1, ...patch }), { replace: true, preventScrollReset: true });
  const setLimit = (key: string, { min, max }: { min?: number; max?: number }) => {
    const others = Object.fromEntries(Object.entries(screen.limits).filter(([k]) => k !== key));
    change({ limits: min === undefined && max === undefined ? others : { ...others, [key]: { ...(min !== undefined && { min }), ...(max !== undefined && { max }) } } });
  };
  const sort = (column: NumberColumn) => change({ sort: column, ascending: screen.sort === column ? !screen.ascending : LOW_FIRST.has(column) });

  const query = useQuery({ queryKey: ["world-screen", writeScreen(screen).toString()], queryFn: () => listStocks(screenQuery(screen)), staleTime: HOUR, placeholderData: keepPreviousData });
  const rows = query.data?.rows;
  const total = query.data?.total ?? 0;
  const from = (screen.page - 1) * PAGE_SIZE;
  const used = Object.keys(screen.limits).length + (screen.sector ? 1 : 0) + (screen.market && !market ? 1 : 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <Button type="button" variant="outline" className="w-full lg:hidden" aria-expanded={open} aria-controls={`${id}-filters`} onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="mr-2 h-4 w-4" aria-hidden /> Filters{used > 0 && ` (${used})`}
        </Button>
        <Card id={`${id}-filters`} role="search" aria-label="Filter companies" className={`space-y-4 p-4 max-lg:mt-3 lg:sticky lg:top-[calc(var(--sticky-top,4rem)+1rem)] lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto ${open ? "" : "max-lg:hidden"}`}>
          {!market && <Choice id={`${id}-market`} label="Country" value={screen.market} onChange={(v) => change({ market: v })} all="Every country" options={STOCK_MARKETS_LISTED.map((m) => ({ value: m.slug, label: m.label }))} />}
          <Choice id={`${id}-sector`} label="Sector" value={screen.sector} onChange={(v) => change({ sector: v })} all="Every sector" options={WORLD_SECTORS.map((s) => ({ value: s.slug, label: s.name }))} />
          {FILTER_FIELDS.map((f) => <RangeField key={f.key} field={f} limit={screen.limits[f.key]} onChange={(limit) => setLimit(f.key, limit)} />)}
        </Card>
      </div>

      <section aria-label="Companies" className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <DelayedInput type="search" aria-label="Find a company by name or ticker" placeholder="Company name or ticker" value={screen.search} onCommit={(q) => change({ search: q })} className="h-11 min-w-0 flex-1 basis-56" />
          <div role="group" aria-label="Columns" className={segmentTrack}>
            {(Object.keys(VIEWS) as View[]).map((v) => <Segment key={v} group={id} selected={view === v} onClick={() => setView(v)}>{VIEWS[v].label}</Segment>)}
          </div>
        </div>
        <ul aria-label="Ready-made filters" className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap">
          {PRESETS.map((p) => {
            const preset = readScreen(new URLSearchParams(p.search));
            return <li key={p.label} className="shrink-0"><Link to={{ search: address({ ...preset, market: screen.market }).toString() }} className={`${chip} text-muted-foreground hover:text-foreground`}>{p.label}</Link></li>;
          })}
        </ul>
        <ActiveFilters screen={screen} fixedMarket={!!market} change={change} />
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          {rows && total > 0 && <>{(from + 1).toLocaleString("en-IN")} to {(from + rows.length).toLocaleString("en-IN")} of <strong className="font-semibold text-foreground">{total.toLocaleString("en-IN")}</strong> companies</>}
        </p>
        <ListNotice query={{ isLoading: query.isLoading, data: rows }} rows={12} empty="No company matches all of these. Loosen or remove a filter." />
        {rows && rows.length > 0 && (
          <div className={query.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={query.isPlaceholderData}>
            <StocksTable caption="Companies that match" rows={rows} columns={VIEWS[view].columns} withMarket={!market} numberedFrom={from + 1} sorting={{ by: screen.sort, ascending: screen.ascending, onSort: sort }} />
          </div>
        )}
        <Pages page={screen.page} total={total} to={(page) => `?${address({ ...screen, page })}`} />
      </section>
    </div>
  );
}
