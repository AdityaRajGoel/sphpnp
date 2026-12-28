import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import LinkTabs from "@/components/world/LinkTabs";
import { StockName, useStockLinks } from "@/components/world/StockLinks";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { shortDate } from "@/lib/market-data";
import { WORLD_HREF } from "@/lib/market-pages";
import { changeIn, getReport, type Holding, type InvestorReport } from "@/lib/market-reports";
import { bigDollars, plain, signed } from "@/lib/world-instruments";
import { FORM_FAQ, FORM_SOURCE, investorHref } from "@/lib/investor-copy";
import NotFound from "@/pages/NotFound";
import { INVESTORS, formFolder, investorAt } from "../../../supabase/functions/_shared/investors";

const DAY = 24 * 60 * 60_000;
const SHOWN = 25;
const TOP = 10;
const NO_CHANGE = 0.05;
/** What happened to the number of shares, in words where a percentage would mislead. */
const moved = (h: Holding): string => (h.isNew ? "New" : h.change === null ? "—" : Math.abs(h.change) < NO_CHANGE ? "No change" : h.change >= 900 ? `${plain(h.change / 100 + 1, "", 0)} times as many` : signed(h.change));

/** What tells two lines of one name apart: Alphabet's classes of share, a warrant, or which of a fund house's funds it is. */
function classOf(h: Holding, all: Holding[]): string | undefined {
  if (all.filter((o) => o.name === h.name).length < 2) return undefined;
  if (h.kind.startsWith("*W")) return "warrants";
  if (/^DEP SHS/i.test(h.kind)) return "depositary shares";
  const [, word, letter] = /\b(CL|CLASS|SER|SERIES)\.? ([A-Z])\b/i.exec(h.kind) ?? [];
  if (letter) return `${/^C/i.test(word) ? "class" : "series"} ${letter.toUpperCase()}`;
  return h.symbol ? undefined : h.kind;
}

function Report({ name, report, cik }: { name: string; report: InvestorReport; cik: number }) {
  const { holdings, value } = report;
  const links = useStockLinks(`investor-${name}`, [...holdings, ...report.bought, ...report.sold].map((h) => h.symbol));
  const top = holdings.slice(0, TOP).reduce((sum, h) => sum + h.value, 0);
  const first = holdings[0];
  const firstName = (first.symbol && links.get(first.symbol)?.name) || first.name;
  return (
    <>
      <Figures
        label={`US shares held by ${name}`} figures={[
          { label: "US shares worth", value: bigDollars(value), note: report.valueBefore ? `${signed(changeIn(value, report.valueBefore))} in a quarter` : undefined },
          { label: "Companies and funds held", value: plain(report.count, "", 0) },
          { label: "Largest holding", value: firstName, note: `${plain((first.value / value) * 100, "%")} of the total` },
          ...(report.count > TOP ? [{ label: "In the ten largest", value: plain((top / value) * 100, "%") }] : []),
          ...(report.options > 0 ? [{ label: "Lines of options", value: plain(report.options, "", 0), note: "Not counted in the total" }] : []),
        ]}
      />
      <section aria-labelledby="holdings" className="mt-12 scroll-mt-28">
        <SectionHeading id="holdings" title={report.count > holdings.length ? `The ${holdings.length} largest holdings` : "Every holding"} subtitle={`On ${shortDate(report.quarter)}, reported on ${shortDate(report.filed)}.`} />
        <div className="mt-4">
          <FactsTable
            caption={`Shares held by ${name}`} head="Company" columns={["Worth", "Share of the total", "Shares", "In a quarter"]} limit={SHOWN}
            rows={holdings.map((h, i) => ({ key: `${h.name}-${h.kind}-${i}`, name: <StockName name={h.name} symbol={h.symbol} links={links} note={classOf(h, holdings)} />, share: (h.value / value) * 100, cells: [bigDollars(h.value), plain((h.value / value) * 100, "%"), plain(h.shares, "", 0), moved(h)] }))}
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {report.before && <>The last column compares the number of shares with {shortDate(report.before)}, so price moves do not count. </>}
          <a href={`${formFolder(cik, report.accession)}/`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-secondary">The original form</a>.
        </p>
      </section>
      {(report.bought.length > 0 || report.sold.length > 0) && (
        <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-2 [&>*]:min-w-0">
          {report.bought.length > 0 && (
            <section aria-labelledby="bought" className="scroll-mt-28">
              <SectionHeading id="bought" title="New in the quarter" subtitle="Not on the form before, largest first." />
              <div className="mt-4"><FactsTable caption={`New holdings of ${name}`} head="Company" columns={["Worth", "Share of the total"]} rows={report.bought.map((h, i) => ({ key: `${h.name}-${i}`, name: <StockName name={h.name} symbol={h.symbol} links={links} />, cells: [bigDollars(h.value), plain((h.value / value) * 100, "%")] }))} /></div>
            </section>
          )}
          {report.sold.length > 0 && (
            <section aria-labelledby="sold" className="scroll-mt-28">
              <SectionHeading id="sold" title="Gone since the last form" subtitle="Held a quarter before and no longer listed." />
              <div className="mt-4"><FactsTable caption={`Holdings ${name} no longer lists`} head="Company" columns={["Worth a quarter before"]} rows={report.sold.map((h, i) => ({ key: `${h.name}-${i}`, name: <StockName name={h.name} symbol={h.symbol} links={links} />, cells: [bigDollars(h.valueBefore)] }))} /></div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

/** /global-markets/investors/:slug - one investor's US shares, quarter on quarter. */
export default function InvestorPage() {
  const investor = investorAt(useParams().slug);
  const report = useQuery({ queryKey: ["market-report", "investor", investor?.slug], queryFn: () => getReport(`investor:${investor!.slug}`), enabled: !!investor, staleTime: DAY });
  if (!investor) return <NotFound />;
  return (
    <WorldPage
      title={`What ${investor.name} holds`}
      seoTitle={`${investor.name}: US Shares It Holds`}
      description={`The US shares ${investor.name} reported to the regulator: its largest holdings, their share of the total, and what it bought and sold in the quarter.`}
      lead={investor.about}
      crumb={investor.name}
      parent={{ name: "Investors", url: `${WORLD_HREF}/investors` }}
      state={stateOf(report)}
      updatedAt={report.data?.filed}
      source={FORM_SOURCE}
      faq={FORM_FAQ}
    >
      {report.data ? <Report name={investor.name} report={report.data} cik={investor.cik} /> : <ReportNotice loading={report.isLoading} />}
      <LinkTabs className="mt-12" label="Other investors" tabs={INVESTORS.filter((i) => i.slug !== investor.slug).map((i) => ({ key: i.slug, label: i.name, to: investorHref(i.slug), current: false }))} />
    </WorldPage>
  );
}
