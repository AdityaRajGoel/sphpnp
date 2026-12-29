import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import DataPageShell from "@/components/DataPageShell";
import SectionHeader from "@/components/ui/section-header";
import { THEMES, themePath, type Theme } from "@/data/themes";
import { useScreenerUniverse } from "@/hooks/useScreenerUniverse";
import { signedPercent } from "@/lib/format-market";
import { median } from "@/lib/market-breadth";
import { newestSession } from "@/lib/price-session";
import { sectorTiles } from "@/lib/sector-heatmap";
import { quotesOf, type Quote } from "@/lib/sector-page";
import { metricValue, type MetricRow } from "@/lib/screener-metrics";
import { themeSymbols, themesOf } from "@/lib/themes";

const FAQ = [
  { q: "What is a theme?", a: "A field of business that cuts across the usual sectors. A data centre needs a builder, a generator maker, a cable maker and a software company, and each sits in a different sector." },
  { q: "How does a company get on a theme page?", a: "It reports sales from that work in its own filing, or it told the exchange about a project in it. The filing or notice is linked beside its name." },
  { q: "Does a theme say which shares will do well?", a: "No. A field can grow while the shares in it fall, because the price may already expect more. The pages show what companies filed and leave the judgement to you." },
];

const figure = (symbols: readonly string[], universe: Map<string, MetricRow> | undefined, id: string) =>
  median(symbols.flatMap((s) => { const v = metricValue(universe?.get(s), id); return v === null ? [] : [v]; }));

/** The newest session's prices: a stock whose price stopped updating would add an old day's move. */
type Session = { rows: Quote[]; when: string };

function ThemeCard({ theme, universe, session }: { theme: Theme; universe: Map<string, MetricRow> | undefined; session: Session }) {
  const symbols = themeSymbols(theme);
  const priced = new Set(session.rows.map((q) => q.symbol));
  const day = session.when === "today" ? "Today" : session.when.replace(/^on /, "");
  const facts = [[day, figure(symbols.filter((s) => priced.has(s)), universe, "change_pct")], ["1 year", figure(symbols, universe, "return_1y")], ["Sales growth", figure(symbols, universe, "sales_growth_yoy")]] as const;
  return (
    <li className="relative flex flex-col rounded-lg border bg-card p-5 hover:border-secondary/50">
      <h2 className="text-h3"><Link to={themePath(theme.slug)} className="underline-offset-4 after:absolute after:inset-0 hover:underline">{theme.title}</Link></h2>
      <p className="mt-1.5 text-sm text-muted-foreground">{theme.lead}</p>
      <ol aria-label="Steps" className="mt-4 flex-1 space-y-1 text-sm">
        {theme.steps.map((s, i) => <li key={s.id} className="flex gap-2.5"><span aria-hidden="true" className="w-4 shrink-0 tabular-nums text-secondary">{i + 1}</span><span>{s.title}</span></li>)}
      </ol>
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t pt-4 text-sm">
        {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{signedPercent(value, 1)}</dd></div>)}
      </dl>
      <p className="mt-3 flex items-center justify-between text-xs text-muted-foreground"><span>{symbols.length} companies; figures are the middle one's</span><ArrowRight aria-hidden="true" className="h-4 w-4" /></p>
    </li>
  );
}

/** Companies that appear in more than one theme, with the step each fills. */
function Shared() {
  const symbols = [...new Set(THEMES.flatMap(themeSymbols))].map((s) => themesOf(s)).filter((m) => m.length > 1).sort((a, b) => b.length - a.length || a[0].placement.name.localeCompare(b[0].placement.name));
  return (
    <section aria-labelledby="shared" className="mt-12">
      <SectionHeader compact id="shared" title="Companies in more than one theme" description="The same factory often serves several fields." />
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {symbols.map((m) => (
          <li key={m[0].placement.symbol} className="border-b py-3 text-sm">
            <Link to={`/stock/${encodeURIComponent(m[0].placement.symbol)}`} className="font-medium underline-offset-4 hover:text-secondary hover:underline">{m[0].placement.name}</Link>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{m.map((x) => <li key={x.theme.slug}><Link to={`${themePath(x.theme.slug)}#${x.step.id}`} className="underline underline-offset-2 hover:text-foreground">{x.theme.title}</Link></li>)}</ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Sectors({ session }: { session: Session }) {
  const tiles = sectorTiles(session.rows);
  if (tiles.length === 0) return null;
  return (
    <section aria-labelledby="sectors" className="mt-12">
      <SectionHeader compact id="sectors" title="Sectors" description={`The change ${session.when}, weighted by company size.`} action={<Link to="/indices" className="text-sm font-medium underline underline-offset-4 hover:text-secondary">Indices and sectors</Link>} />
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.slug}><Link to={`/sectors/${t.slug}`} className="flex items-baseline justify-between gap-3 rounded-md border bg-card px-3.5 py-3 text-sm hover:border-secondary/50">
            <span className="font-medium">{t.name} <span className="text-xs font-normal text-muted-foreground">{t.count}</span></span><span className="tabular-nums">{signedPercent(t.changePct, 1)}</span>
          </Link></li>
        ))}
      </ul>
    </section>
  );
}

/** /themes: fields of business that cut across sectors, and the sectors themselves. */
export default function ThemesPage() {
  const universe = useScreenerUniverse();
  const session = useMemo(() => newestSession(quotesOf(universe.data?.values() ?? [])), [universe.data]);
  return (
    <DataPageShell
      path="/themes" title="Themes" crumb="Themes" faq={FAQ}
      seoTitle="Stock Themes in India: Data Centres, Defence, EVs, Electronics"
      seoDescription="Which listed companies build and supply India's data centres, defence, railways, solar, power grid, electronics and electric vehicles, with the share of sales each filed."
      description="Follow one field from start to finish: who does each step, how much of their sales it is, and what they have won lately."
    >
      <div data-list-state={universe.isPending ? "loading" : universe.isError ? "error" : "ready"}>
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{THEMES.map((t) => <ThemeCard key={t.slug} theme={t} universe={universe.data} session={session} />)}</ul>
        <Shared />
        <Sectors session={session} />
        <p className="mt-10 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">The day's change counts only companies priced in the newest session. A theme's middle figure is the median of its companies, so one large company does not decide it. For information only, not investment advice.</p>
      </div>
    </DataPageShell>
  );
}
