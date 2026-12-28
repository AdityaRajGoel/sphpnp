import { signedPercent } from "@/lib/format-market";
import { useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useInView } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { EASE_OUT } from "@/lib/motion";
import MarketTreemap from "@/components/home/MarketTreemap";
import SectionHeader from "@/components/ui/section-header";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { isPrerender } from "@/lib/prerender";
import { Segment, segmentTrack } from "@/components/ui/segmented";
import { fetchUniverseFile } from "@/lib/universe-file";
import { readUniverseTable } from "@/lib/universe-table";
import { liteStock, withLite } from "@/hooks/useScreenerStocks";
import { toQuotes } from "@/hooks/useScreenerUniverse";
import { foSymbols, istToday } from "@/lib/market-data";
import { istDateTime } from "@/lib/market-movers";
import { shortDay } from "@/lib/ist";
import { priceSession } from "@/lib/price-session";
import {
  breadthCounts, capBuckets, inScope, latestSession, pickMovers, tradedValueCr,
  type CapBucket, type MoverFilter, type MoverList, type MoverScope,
} from "@/lib/home-movers";

const ROWS = 10;
const LISTS: { id: MoverList; label: string }[] = [
  { id: "gainers", label: "Gainers" },
  { id: "losers", label: "Losers" },
  { id: "active", label: "Most active" },
];
const SEGMENTS: { id: MoverScope["segment"]; label: string }[] = [
  { id: "all", label: "All stocks" },
  { id: "fno", label: "F&O" },
];
const CAPS: { id: MoverScope["cap"]; label: string }[] = [
  { id: "all", label: "All caps" },
  { id: "large", label: "Large" },
  { id: "mid", label: "Mid" },
  { id: "small", label: "Small" },
];
const CAP_TAG: Record<CapBucket, string> = { large: "Large", mid: "Mid", small: "Small" };
const FULL_LIST = [
  { to: "/markets/top-gainers", label: "Top gainers on NSE" },
  { to: "/markets/top-losers", label: "Top losers on NSE" },
  { to: "/markets/most-active", label: "Most active by value" },
];
const EMPTY: Record<MoverList, string> = {
  gainers: "No stock in this filter closed higher in the session.",
  losers: "No stock in this filter closed lower in the session.",
  active: "No trades recorded for this filter in the session.",
};

const num = (v: number, d = 2) => v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number) => signedPercent(v);

/** Every quote the screener serves, live and end-of-day, cut to the freshest session. */
async function loadMovers() {
  const file = await fetchUniverseFile();
  const live = toQuotes(file ? file.quotes : await readUniverseTable("quotes"));
  const all = withLite(live, (file?.lite ?? []).map(liteStock));
  const session = latestSession(all);
  const asOf = session.reduce((max, r) => (r.updated_at > max ? r.updated_at : max), "");
  // Sizes rank the whole universe, before the session cut, so a stock's bucket never depends on whether it has traded yet.
  return { caps: capBuckets(all), session, asOf };
}

function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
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

function Tag({ children }: { children: string }) {
  return <span className="rounded-md border border-border px-1.5 py-px font-sans text-xs font-medium leading-4 text-muted-foreground">{children}</span>;
}

/** One proportional bar per count, in one ink: the labels carry the meaning, not the colour. */
function CountBar({ label, count, total }: { label: string; count: number; total: number }) {
  const still = usePrefersReducedMotion() || isPrerender();
  return (
    <div>
      <div className="flex items-baseline justify-between font-sans text-[0.9375rem]">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{count.toLocaleString("en-IN")}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-pill bg-muted" aria-hidden>
        <motion.div
          className="h-full origin-left rounded-pill bg-secondary"
          style={{ width: `${total > 0 ? (count / total) * 100 : 0}%` }}
          initial={still ? false : { scaleX: 0 }}
          // motion-exempt: bar grows from its baseline; scaleX only.
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
        />
      </div>
    </div>
  );
}

/**
 * Home: the session's gainers, losers and most traded, filtered the way the
 * market pages are read (cash or F&O, by size), with the breadth of the same
 * filter beside it. Loads once the section nears the screen, and never in the
 * prerender: these are live figures.
 */
export default function MarketMovers() {
  const still = usePrefersReducedMotion() || isPrerender();
  const ref = useRef<HTMLElement>(null);
  const near = useInView(ref, { once: true, margin: "600px 0px" });
  const enabled = near && !isPrerender();
  const movers = useQuery({ queryKey: ["home-movers"], queryFn: loadMovers, staleTime: 5 * 60_000, retry: 1, enabled });
  const fno = useQuery({ queryKey: ["fo-symbols"], queryFn: foSymbols, staleTime: 24 * 60 * 60_000, retry: 1, enabled });
  const [filter, setFilter] = useState<MoverFilter>({ list: "gainers", segment: "all", cap: "all" });
  const set = <K extends keyof MoverFilter>(key: K) => (value: MoverFilter[K]) => setFilter((f) => ({ ...f, [key]: value }));

  const fnoSet = fno.data;
  const view = useMemo(() => {
    if (!movers.data || (filter.segment === "fno" && !fnoSet)) return null;
    const { session, caps } = movers.data;
    const fnoNames = fnoSet ?? new Set<string>();
    return { rows: pickMovers(session, caps, fnoNames, filter, ROWS), breadth: breadthCounts(inScope(session, caps, fnoNames, filter)) };
  }, [movers.data, fnoSet, filter]);

  const fnoFailed = filter.segment === "fno" && fno.isError;
  const failed = movers.isError || fnoFailed;
  const loading = !failed && !view;
  const asOf = movers.data?.asOf ?? "";
  const session = asOf ? priceSession(asOf) : null;
  const today = session !== null && session === istToday();
  // Most active ranks by traded value: on phones that column takes the price's place.
  const showValue = filter.list === "active";

  return (
    <section ref={ref} aria-labelledby="movers-h" className="container mx-auto px-4 py-12 md:py-28">
      <SectionHeader
        id="movers-h"
        eyebrow="Today on the market"
        title={asOf && !today ? "The last session's movers" : "Today's movers"}
        description={
          asOf
            ? `${today ? `As of ${istDateTime(asOf)} IST` : `Close of ${shortDay(session!)}`}, from ${movers.data!.session.length.toLocaleString("en-IN")} NSE stocks. Gainers rose most, losers fell most.`
            : "Which stocks moved most today, from the NSE stocks our screener tracks."
        }
      />

      {/* The treemap is a desktop and tablet view: on a phone its tiles are too small to read. */}
      {movers.data && <div className="mt-8 max-md:hidden"><MarketTreemap rows={movers.data.session} /></div>}
      <div className="mt-10 flex flex-wrap gap-3">
        <Segmented label="List" options={LISTS} value={filter.list} onChange={set("list")} />
        <Segmented label="Segment" options={SEGMENTS} value={filter.segment} onChange={set("segment")} />
        <Segmented label="Company size" options={CAPS} value={filter.cap} onChange={set("cap")} />
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-12">
        <div data-ui className="min-h-[38.5rem] overflow-x-auto surface rounded-surface border bg-card lg:col-span-8">
          <table className="data-table w-full font-sans text-[0.9375rem] tabular-nums">
            <caption className="sr-only">
              {LISTS.find((l) => l.id === filter.list)!.label}, {SEGMENTS.find((s) => s.id === filter.segment)!.label}, {CAPS.find((c) => c.id === filter.cap)!.label}
            </caption>
            <thead>
              <tr className="whitespace-nowrap text-left text-[0.8125rem]">
                <th scope="col" className="px-4 md:px-6">Stock</th>
                <th scope="col" className={`${showValue ? "hidden sm:table-cell" : ""} px-3 text-right`}>Price (₹)</th>
                <th scope="col" className="px-3 text-right">Change</th>
                <th scope="col" className={`${showValue ? "" : "hidden sm:table-cell"} px-4 text-right md:px-6`}>Traded (₹ cr)</th>
              </tr>
            </thead>
            <tbody>
              {loading &&
                Array.from({ length: ROWS }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={4} className="h-[3.625rem] px-4 md:px-6">
                      <span className="block h-4 w-48 skeleton rounded" />
                    </td>
                  </tr>
                ))}
              {failed && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-muted-foreground md:px-6">
                    {fnoFailed ? "The F&O stock list did not load. Try All stocks, or reload the page." : "Prices did not load. Reload the page, or see the full lists below."}
                  </td>
                </tr>
              )}
              {view?.rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-muted-foreground md:px-6">{EMPTY[filter.list]}</td>
                </tr>
              )}
              {view?.rows.map((r, i) => {
                const cap = movers.data!.caps.get(r.symbol);
                return (
                  <motion.tr
                    key={r.symbol}
                    initial={still ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, delay: i * 0.03, ease: EASE_OUT }}
                  >
                    <th scope="row" className="h-[3.625rem] px-4 text-left font-normal md:px-6">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="font-semibold hover:text-secondary focus-visible:text-secondary">{r.symbol}</Link>
                        <span className="flex gap-1">
                          {cap && <Tag>{CAP_TAG[cap]}</Tag>}
                          {fnoSet?.has(r.symbol) && <Tag>F&amp;O</Tag>}
                        </span>
                      </span>
                      <span className="block max-w-[9rem] truncate text-[0.8125rem] sm:max-w-[16rem] text-muted-foreground">{r.name}</span>
                    </th>
                    <td className={`${showValue ? "hidden sm:table-cell" : ""} px-3 text-right`}>{num(r.price)}</td>
                    <td className={`px-3 text-right ${r.change_pct > 0 ? "text-gain" : r.change_pct < 0 ? "text-destructive" : ""}`}>{pct(r.change_pct)}</td>
                    <td className={`${showValue ? "" : "hidden sm:table-cell"} px-4 text-right text-muted-foreground md:px-6`}>{num(tradedValueCr(r), tradedValueCr(r) >= 100 ? 0 : 1)}</td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <aside data-ui aria-labelledby="movers-breadth-h" className="flex flex-col surface rounded-surface border bg-card p-6 lg:col-span-4 lg:self-start">
          <h3 id="movers-breadth-h" className="font-heading text-[1.375rem] leading-tight">Breadth of this filter</h3>
          {view ? (
            <>
              <p className="mt-1 font-sans text-sm text-muted-foreground">{view.breadth.total.toLocaleString("en-IN")} stocks</p>
              <div className="mt-6 space-y-4">
                <CountBar label="Advancing" count={view.breadth.advances} total={view.breadth.total} />
                <CountBar label="Declining" count={view.breadth.declines} total={view.breadth.total} />
                <CountBar label="Unchanged" count={view.breadth.unchanged} total={view.breadth.total} />
              </div>
              <dl className="mt-8 grid grid-cols-2 gap-1 font-sans tabular-nums">
                <div className="rounded-xl bg-muted/60 p-3">
                  <dt className="text-sm text-muted-foreground">Touched a 52-week high</dt>
                  <dd className="mt-1 text-2xl font-semibold">{view.breadth.highs.toLocaleString("en-IN")}</dd>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <dt className="text-sm text-muted-foreground">Touched a 52-week low</dt>
                  <dd className="mt-1 text-2xl font-semibold">{view.breadth.lows.toLocaleString("en-IN")}</dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="mt-6 space-y-4" aria-hidden>
              {[0, 1, 2].map((i) => <span key={i} className="block h-9 skeleton rounded" />)}
              <span className="!mt-8 block h-20 skeleton rounded" />
            </div>
          )}
          <p className="mt-auto pt-8 font-sans text-sm text-muted-foreground">
            Company size ranks market cap across the stocks we track: the largest 100 are large, the next 150 mid, the rest small.
          </p>
        </aside>
      </div>

      <nav aria-label="Full mover lists" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-sans text-base">
        {FULL_LIST.map((l) => (
          <Link key={l.to} to={l.to} className="inline-flex min-h-11 items-center font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">{l.label}</Link>
        ))}
      </nav>
    </section>
  );
}
