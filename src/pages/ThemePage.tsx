import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import DataPageShell from "@/components/DataPageShell";
import OfficialFigures from "@/components/themes/OfficialFigures";
import StepFlow from "@/components/themes/StepFlow";
import StepTable from "@/components/themes/StepTable";
import ThemeAssets from "@/components/themes/ThemeAssets";
import ThemeIndexChart from "@/components/themes/ThemeIndexChart";
import ThemeNews from "@/components/themes/ThemeNews";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { THEMES, themeBySlug, themePath, type Theme } from "@/data/themes";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { loadEventsSince } from "@/lib/company-events";
import { filedDay } from "@/lib/filing-facts";
import { istToday } from "@/lib/market-data";
import { loadDatesAhead } from "@/lib/sector-page";
import { loadFiledLines, loadSmallFigures, loadThemeAssets, loadThemeNews, stepRows, themeFacts, themeSymbols } from "@/lib/themes";
import NotFound from "@/pages/NotFound";
import { countedOver } from "../../supabase/functions/_shared/event-coverage";

const STALE_MS = 30 * 60_000;
const DAYS_AHEAD = 45;
const DATES_SHOWN = 12;

const FAQ = [
  { q: "How were the companies on this page chosen?", a: "Each one reports sales from this work in its own yearly or quarterly filing, or told the exchange about a project in it. The filing or notice is linked beside its name. It is not a list of every company in the field, and being on it is not a view on the share." },
  { q: "What does the share of sales cover?", a: "The whole product line as the company files it. A maker of generators sells them to hospitals and factories as well as data centres, so the share shows how much the company depends on that product, not on this field alone." },
  { q: "Why do some companies show a notice instead of a share?", a: "Their filings do not split this work out from the rest of the business. The notice shows that the work exists, not how large it is." },
  { q: "Is this a recommendation?", a: "No. The page puts filed facts side by side. It does not say which company, fund or bond to buy or sell." },
];

function Calendar({ symbols }: { symbols: readonly string[] }) {
  const today = istToday();
  const events = useQuery({ queryKey: ["theme-dates", symbols, today], queryFn: () => loadDatesAhead(symbols, today, DAYS_AHEAD), staleTime: STALE_MS });
  const own = (events.data ?? []).slice(0, DATES_SHOWN);
  if (own.length === 0) return null;
  return (
    <section aria-labelledby="ahead" className="mt-12">
      <SectionHeader compact id="ahead" title="Dates ahead" description="Results, meetings and payouts these companies have announced." action={<Link to="/results-calendar" className="text-sm font-medium underline underline-offset-4 hover:text-secondary print:hidden">Full calendar</Link>} />
      <Card className="mt-4 p-5">
        <ul className="grid gap-x-8 text-sm md:grid-cols-2">
          {own.map((e) => (
            <li key={e.event_key} className="flex gap-4 border-b py-2 last:border-0">
              <time dateTime={e.event_date} className="w-24 shrink-0 tabular-nums text-muted-foreground">{filedDay(e.event_date)}</time>
              <span className="min-w-0"><Link to={`/stock/${encodeURIComponent(e.symbol!)}`} className="font-medium underline-offset-4 hover:text-secondary hover:underline">{e.company}</Link> <span className="text-muted-foreground">{e.purpose}</span></span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

function ThemeReport({ theme }: { theme: Theme }) {
  const { hash } = useLocation();
  const symbols = useMemo(() => themeSymbols(theme), [theme]);
  const filed = useQuery({ queryKey: ["theme-filings", theme.slug], queryFn: () => loadFiledLines(symbols), staleTime: STALE_MS });
  const universe = useScreenerUniverse();
  const small = useQuery({ queryKey: ["theme-small-figures", theme.slug], queryFn: () => loadSmallFigures(symbols), staleTime: STALE_MS });
  const news = useQuery({ queryKey: ["theme-news", theme.slug], queryFn: () => loadThemeNews(theme), staleTime: STALE_MS });
  const assets = useQuery({ queryKey: ["theme-assets", theme.slug], queryFn: () => loadThemeAssets(theme), staleTime: STALE_MS });
  const since = useQuery({ queryKey: ["events-since"], queryFn: loadEventsSince, staleTime: STALE_MS });
  const steps = useMemo(() => theme.steps.map((s) => ({ step: s, rows: stepRows(s, filed.data, universe.data, small.data) })), [theme, filed.data, universe.data, small.data]);
  const facts = themeFacts(theme, steps.flatMap((s) => s.rows), news.data?.orders ?? [], since.data ?? null);
  const loading = filed.isPending || universe.isPending;
  const state = loading ? "loading" : filed.isError ? "error" : "ready";
  const span = since.data ? ` ${countedOver(since.data, istToday())}` : "";

  // A link to one step arrives before its table has its rows, so go there again once it does.
  useEffect(() => {
    if (state === "ready" && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [state, hash]);

  return (
    <DataPageShell
      path={themePath(theme.slug)} title={theme.title} crumb={theme.title} trail={[{ name: "Themes", url: "/themes" }]} faq={FAQ}
      seoTitle={`${theme.title} Stocks in India: Who Does What`}
      seoDescription={`${symbols.length} listed companies in ${theme.title.toLowerCase()}, step by step, with the share of sales each one filed, new orders, and related funds and bonds.`}
      description={theme.lead}
      actions={<Button variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden="true" />Print or save as PDF</Button>}
    >
      <div data-list-state={state}>
        <OfficialFigures figures={theme.figures} />
        <section aria-labelledby="how" className="mt-8 grid gap-6 lg:grid-cols-2">
          <div>
            <h2 id="how" className="text-h3">How it works</h2>
            <p className="mt-2 max-w-prose leading-relaxed">{theme.how}</p>
          </div>
          {facts.length > 0 && (
            <div>
              <h2 className="text-h3">In figures</h2>
              <ul className="mt-2 max-w-prose list-disc space-y-1.5 pl-5 leading-relaxed">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
            </div>
          )}
        </section>
        <div className="mt-8"><StepFlow steps={theme.steps} /></div>

        {filed.isError && <Card className="mt-8 p-6 text-sm text-muted-foreground">The filed shares could not be loaded. Please try again shortly.</Card>}
        {loading && <div className="mt-10"><LoadingNotice label="Loading the companies" /></div>}
        {steps.map(({ step, rows }, i) => (
          <section key={step.id} id={step.id} aria-labelledby={`${step.id}-title`} className="mt-12 scroll-mt-28">
            <SectionHeader compact id={`${step.id}-title`} title={<><span>{i + 1}.</span>{" "}<span>{step.title}</span></>} description={step.does} />
            <div className="mt-4">{loading ? <Skeleton className="h-48 w-full" /> : <StepTable title={step.title} rows={rows} failed={filed.isError} />}</div>
          </section>
        ))}

        {news.isError && <Card className="mt-12 p-6 text-sm text-muted-foreground">The orders and notices could not be loaded. Please try again shortly.</Card>}
        {news.data && <ThemeNews orders={news.data.orders} other={news.data.other} sales={news.data.sales} span={span} />}
        {theme.links.indices[0] && <ThemeIndexChart index={theme.links.indices[0]} />}
        {assets.isError && <Card className="mt-12 p-6 text-sm text-muted-foreground">The related indices, funds and bonds could not be loaded. Please try again shortly.</Card>}
        {assets.data && <ThemeAssets assets={assets.data} commodities={theme.links.commodities} />}
        <Calendar symbols={symbols} />

        <nav aria-label="Other themes" className="mt-12 print:hidden">
          <h2 className="text-h3">Other themes</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {THEMES.filter((t) => t.slug !== theme.slug).map((t) => <li key={t.slug}><Link to={themePath(t.slug)} className="inline-block rounded-md border px-3 py-2 text-sm hover:border-secondary/50 hover:text-secondary">{t.title}</Link></li>)}
          </ul>
        </nav>
        <p className="mt-10 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Shares of sales are from each company's yearly sustainability report or quarterly segment note, and cover the whole product line named. Market value, P/E and sales growth cover the whole company; sales growth compares the latest quarter with the same quarter a year earlier. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}

/** /themes/:slug: one field of business, step by step, with the filed evidence for each company. */
export default function ThemePage() {
  const theme = themeBySlug(useParams().slug);
  return theme ? <ThemeReport key={theme.slug} theme={theme} /> : <NotFound />;
}
