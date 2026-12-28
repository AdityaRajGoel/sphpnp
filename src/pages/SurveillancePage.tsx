import { useMemo, useState } from "react";
import { useStackTable } from "@/hooks/use-stack-table";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { loadListed } from "@/lib/listed-companies";
import { MEASURE_FILTERS, MEASURE_LABEL, alsoFor, fetchSurveillance, filterRows, stagesOf, type MeasureFilter, type SurveillanceRow } from "@/lib/surveillance";

const STALE_MS = 10 * 60_000;
const PAGE = 50;
const NO_ROWS: SurveillanceRow[] = [];

const CSV_COLUMNS: CsvColumn<SurveillanceRow>[] = [
  { header: "Symbol", value: (r) => r.symbol }, { header: "Measure", value: (r) => MEASURE_LABEL[r.measure] },
  { header: "Stage", value: (r) => r.stage }, { header: "NSE description", value: (r) => r.detail }, { header: "List date", value: (r) => r.asOf },
];

const FAQ_ITEMS = [
  { q: "What is ASM?", a: "The Additional Surveillance Measure is a framework the exchanges use to watch stocks whose price, volume or volatility has moved out of line with their past behaviour. It does not say anything about the company. A listed stock can be placed in a long-term or a short-term ASM list, each with stages, and the higher stages carry stricter trading conditions such as higher margins or trading only in a trade-for-trade segment." },
  { q: "What is GSM?", a: "The Graded Surveillance Measure is a SEBI-exchange framework applied to stocks whose price looks out of step with their financials. It is graded in stages, and each stage adds restrictions, from a price band and delivery-only trading to a deposit from the buyer and trading once a week. Stage 0 means the stock has been shortlisted." },
  { q: "Does being on the list mean the company is in trouble?", a: "No. The lists are triggered by trading patterns and price behaviour against a rule set. They are a market-conduct measure, not a statement about the company's business, and a stock leaves the list when the exchange's review finds the conditions no longer apply." },
  { q: "What does the date on this page mean?", a: "It is the date of the NSE list we read. We keep the current list only, so it does not show when a stock first entered it. The exchange's circulars carry that history." },
];

export default function SurveillancePage() {
  const stackRef = useStackTable();
  const q = useQuery({ queryKey: ["surveillance"], queryFn: fetchSurveillance, staleTime: STALE_MS, enabled: !isPrerender() });
  const [measure, setMeasure] = useState<MeasureFilter>("all");
  const [stage, setStage] = useState("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const names = useQuery({ queryKey: ["listed-names"], queryFn: loadListed, staleTime: 60 * 60_000, enabled: !isPrerender() });
  const nameOf = useMemo(() => new Map((names.data ?? []).map((s) => [s.symbol, s.name])), [names.data]);
  const all = q.data ?? NO_ROWS;
  const rows = useMemo(() => filterRows(all, { measure, stage, q: search }, nameOf), [all, measure, stage, search, nameOf]);
  const stages = useMemo(() => stagesOf(measure === "all" ? all : all.filter((r) => r.measure === measure)), [all, measure]);
  const listDate = all.find((r) => r.asOf)?.asOf ?? null;
  const counts = useMemo(() => Object.fromEntries(MEASURE_FILTERS.slice(1).map((m) => [m.id, all.filter((r) => r.measure === m.id).length])), [all]);

  return (
    <DataPageShell
      path="/surveillance" crumb="ASM / GSM list"
      seoTitle="ASM and GSM Stock List Today: NSE Surveillance Stages"
      seoDescription="Stocks currently under NSE's Additional Surveillance Measure (long-term and short-term ASM) and Graded Surveillance Measure (GSM), by stage, with a plain-English explainer."
      title="ASM and GSM surveillance list"
      description="Stocks the exchange is currently watching under its Additional (ASM) and Graded (GSM) Surveillance Measures, with the stage each is at. A trading-conduct list, not a view on the company."
      faq={FAQ_ITEMS}
      actions={<DownloadCsv rows={rows} columns={CSV_COLUMNS} filename="surveillance-list" />}
    >
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {MEASURE_FILTERS.slice(1).map((m) => (
          <Card key={m.id} className="p-4">
            <div className="text-xs font-medium text-muted-foreground">{m.label}</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{q.isLoading ? "…" : (counts[m.id] ?? 0).toLocaleString("en-IN")}</div>
            <div className="text-xs text-muted-foreground">{m.id === "gsm" ? "stocks, stage 0 and up" : m.id === "asm_long" ? "stocks, stages I to IV" : "stocks, stages I to II"}</div>
          </Card>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Measure</span>
          <div role="group" aria-label="Measure" className={`${segmentTrack} max-w-full overflow-x-auto`}>
            {MEASURE_FILTERS.map((m) => (
              <button key={m.id} type="button" aria-pressed={measure === m.id} onClick={() => { setMeasure(m.id); setStage("all"); }} className={segmentItem(measure === m.id)}>{m.label}</button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Stage</span>
          <div role="group" aria-label="Stage" className={`${segmentTrack} max-w-full overflow-x-auto`}>
            {["all", ...stages].map((s) => (
              <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} className={segmentItem(stage === s)}>{s === "all" ? "All" : s}</button>
            ))}
          </div>
        </div>
        <Input value={search} onChange={(e) => setSearch(e.target.value.slice(0, 20))} placeholder="Company or symbol" aria-label="Search by company or symbol" className="h-11 w-full sm:w-56 md:h-9" />
        {listDate && <p className="ml-auto text-xs text-muted-foreground">NSE list of {shortDate(listDate)} · {rows.length.toLocaleString("en-IN")} shown</p>}
      </div>

      {q.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : q.isError ? (
        <EmptyState text="The surveillance list could not be loaded. Please refresh in a moment." />
      ) : rows.length === 0 ? (
        <EmptyState text="No stocks match these filters." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table aria-label="Stocks under surveillance" ref={stackRef} className="stack-table w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Measure</th>
                <th scope="col" className="px-3 py-2.5 text-left font-medium">Stage</th>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">Also on the list for</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, shown).map((r) => (
                <tr key={`${r.symbol}-${r.measure}`} className="border-t hover:bg-muted/30">
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className="font-semibold hover:text-secondary hover:underline underline-offset-2">{nameOf.get(r.symbol) ?? r.symbol}</Link>
                    {nameOf.has(r.symbol) && <span className="block text-xs text-muted-foreground">{r.symbol}</span>}
                  </th>
                  <td className="whitespace-nowrap px-3 py-2">{MEASURE_LABEL[r.measure]}</td>
                  <td className="px-3 py-2 tabular-nums">{r.stage}</td>
                  <td className="stack-wide px-4 py-2 text-muted-foreground">{alsoFor(r.detail)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {rows.length > shown && <Button variant="outline" className="mt-3" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more of {rows.length}</Button>}

      <section className="mt-8 max-w-prose space-y-2 text-sm leading-relaxed text-muted-foreground" aria-labelledby="asm-gsm-explainer">
        <h2 id="asm-gsm-explainer" className="text-lg font-semibold text-foreground">How to read the stages</h2>
        <p><strong className="text-foreground">ASM</strong> has a long-term list (stages I to IV) and a short-term list (stages I and II). A higher stage means stricter conditions on trading the stock, such as a higher margin requirement or settlement on a trade-for-trade basis.</p>
        <p><strong className="text-foreground">GSM</strong> has four stages, I to IV, above a shortlist called stage 0. Each stage adds conditions, for example a price band, delivery-only trading, a deposit from the buyer and trading once a week. A few stocks still carry stage VI from the older six-stage version. A few rows mention more than one framework (for example ESM, the Enhanced Surveillance Measure, or IBC, the insolvency code); the last column names the other one.</p>
        <p>What each stage changes, and how a stock leaves the list: <Link to="/learn/asm-and-gsm-stages" className="font-medium text-secondary underline-offset-2 hover:underline">ASM and GSM stages explained</Link>.</p>
        <p>Source: NSE ASM and GSM lists. These are exchange measures on trading, not ratings, and we draw no conclusion from them.</p>
      </section>
    </DataPageShell>
  );
}
