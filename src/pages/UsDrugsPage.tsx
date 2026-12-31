import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Loaded, Section } from "@/components/economy/parts";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { applicationKind, applicationUrl, countByCompany, gather, loadAllDrugs, loadNames, recallClass, type UsDrugCount, type UsDrugRow, type UsRecall } from "@/lib/us-drugs";

const STALE_MS = 6 * 60 * 60_000;
const LISTED = 100;

const FAQ = [
  { q: "What does an approval mean?", a: "The company may sell that medicine in the United States. Most are generics: copies of a medicine whose patent has ended. An approval says nothing about when sales start or how large they will be, and several companies are often approved for the same medicine on the same day." },
  { q: "What is a recall?", a: "The company takes a batch, or all, of a product off the US market. The regulator sorts recalls into three classes: class I could cause serious harm or death, class II is temporary harm or a small chance of serious harm, class III is unlikely to cause harm." },
  { q: "How are companies matched?", a: "By the name on the application or the recall, including the subsidiaries that each company names in its own filings. A medicine approved under a partner's name is not counted. Factory inspections and warning letters are not part of this data." },
];

const HEAD = "bg-muted px-3 text-left";
const NUM = "num bg-muted px-3";
type Names = ReadonlyMap<string, string>;

const Company = ({ symbol, names }: { symbol: string; names: Names }) => (
  <Link to={`/stock/${encodeURIComponent(symbol)}`} className="font-semibold underline-offset-2 hover:text-secondary hover:underline">{names.get(symbol) ?? symbol}</Link>
);

function CountTable({ rows, names }: { rows: UsDrugCount[]; names: Names }) {
  const ref = useStackTable();
  return (
    <Card className="max-h-[60vh] overflow-auto p-0 [contain:paint]">
      <table ref={ref} className="stack-table data-table w-full text-sm tabular-nums">
        <caption className="sr-only">US approvals and recalls by company</caption>
        <thead className="sticky top-0 z-[2]"><tr><th scope="col" className={HEAD}>Company</th><th scope="col" className={NUM}>Approved, 12 months</th><th scope="col" className={NUM}>The 12 before</th><th scope="col" className={NUM}>Recalls, 12 months</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.symbol}><th scope="row" className="px-3 text-left font-normal"><Company symbol={r.symbol} names={names} /></th><td className="num px-3">{r.approvals}</td><td className="num px-3">{r.before}</td><td className="num px-3">{r.recalls}</td></tr>
        ))}</tbody>
      </table>
    </Card>
  );
}

function ApprovalTable({ rows, names }: { rows: UsDrugRow[]; names: Names }) {
  const ref = useStackTable();
  return (
    <Card className="max-h-[60vh] overflow-auto p-0 [contain:paint]">
      <table ref={ref} className="stack-table data-table w-full text-sm">
        <caption className="sr-only">Newest US approvals</caption>
        <thead className="sticky top-0 z-[2]"><tr><th scope="col" className={HEAD}>Medicine</th><th scope="col" className={HEAD}>Company</th><th scope="col" className={HEAD}>Kind</th><th scope="col" className={NUM}>Approved</th></tr></thead>
        <tbody>{rows.map((r) => {
          const url = applicationUrl(r.ref);
          return (
            <tr key={r.ref}>
              <th scope="row" className="px-3 text-left font-normal">
                {url ? <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium underline-offset-2 hover:underline">{r.product}</a> : <span className="font-medium">{r.product}</span>}
              </th>
              <td className="px-3"><Company symbol={r.symbol} names={names} /></td><td className="px-3">{applicationKind(r.class)}</td><td className="num px-3">{shortDate(r.day)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </Card>
  );
}

function RecallList({ rows, names }: { rows: UsRecall[]; names: Names }) {
  return (
    <Card className="max-h-[60vh] overflow-auto p-0">
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.ref} className="px-4 py-3 text-sm">
            <div className="flex justify-between gap-3"><Company symbol={r.symbol} names={names} /><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{shortDate(r.day)}</span></div>
            <p className="mt-0.5 break-words">{r.product}{r.others > 0 && ` and ${r.others} more`}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{recallClass(r.class)}{r.open && " · still open"}{r.detail && ` · Reason given: ${r.detail}`}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const columns = [
  { header: "Kind", value: (r: UsDrugRow) => r.kind }, { header: "Date", value: (r: UsDrugRow) => r.day }, { header: "Symbol", value: (r: UsDrugRow) => r.symbol },
  { header: "Filed under", value: (r: UsDrugRow) => r.firm }, { header: "Product", value: (r: UsDrugRow) => r.product }, { header: "Class", value: (r: UsDrugRow) => r.class },
  { header: "Detail", value: (r: UsDrugRow) => r.detail }, { header: "Number", value: (r: UsDrugRow) => r.ref },
];

async function load() {
  const rows = await loadAllDrugs();
  return { rows, names: await loadNames([...new Set(rows.map((r) => r.symbol))]) };
}

/** /us-drug-approvals: medicines Indian listed companies may sell in the US, and those they recalled there. */
export default function UsDrugsPage() {
  const live = !isPrerender();
  const query = useQuery({ queryKey: ["us-drugs"], queryFn: load, staleTime: STALE_MS, enabled: live });
  const view = useMemo(() => {
    const rows = query.data?.rows ?? [];
    return { ...gather(rows), companies: countByCompany(rows) };
  }, [query.data]);
  const names = query.data?.names ?? new Map<string, string>();
  const waiting = { live, query, empty: !query.data?.rows.length, emptyText: "Figures appear after the first collection from openFDA." };
  return (
    <DataPageShell
      seoTitle="US FDA Approvals and Recalls of Indian Drug Makers"
      seoDescription="Medicines the US FDA approved for Indian listed drug makers and the ones they recalled, by company, with the reason given. From openFDA."
      path="/us-drug-approvals" title="US drug approvals and recalls" crumb="US drug approvals"
      description="What the US drug regulator (FDA) approved for Indian listed companies, and what they recalled there."
      faq={FAQ}
      actions={<DownloadCsv rows={query.data?.rows ?? []} filename="us-drug-approvals-and-recalls" columns={columns} />}
    >
      <Section id="companies" title="By company" subtitle="Approvals and recalls in the last twelve months, beside the approvals of the twelve before.">
        <Loaded {...waiting} height="h-[34rem]"><CountTable rows={view.companies} names={names} /></Loaded>
      </Section>
      <Section id="approvals" title="Newest approvals" subtitle={`The last ${LISTED}. Each medicine opens the regulator's own page.`}>
        <Loaded {...waiting} height="h-96"><ApprovalTable rows={view.approvals.slice(0, LISTED)} names={names} /></Loaded>
      </Section>
      <Section id="recalls" title="Newest recalls" subtitle={`The last ${LISTED}, products recalled together shown as one.`}>
        <Loaded {...waiting} height="h-96"><RecallList rows={view.recalls.slice(0, LISTED)} names={names} /></Loaded>
      </Section>
      <p className="mt-10 text-xs text-muted-foreground">
        Source: openFDA, a public service of the US Food and Drug Administration, which does not vouch for this page. The download holds two years. Information only, not medical or investment advice.
      </p>
    </DataPageShell>
  );
}
