import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Loaded, Section } from "@/components/economy/parts";
import FactsTable from "@/components/world/FactsTable";
import Figures from "@/components/world/Figures";
import { signedPercent } from "@/lib/format-market";
import { formatCrore } from "@/lib/fundamentals";
import { getIpos, type Ipo } from "@/lib/ipo";
import { byBoard, byDemand, byManager, byMonth, firstDayExtremes, groupOf, listedInYear, type IpoGroup } from "@/lib/ipo-statistics";
import { istToday, shortDate } from "@/lib/market-data";

const PATH = "/ipo-statistics";
const STALE_MS = 30 * 60_000;
const EXTREMES = 8;
const MANAGERS_SHOWN = 15;
const change = (v: number | null | undefined) => (v === null || v === undefined ? "—" : signedPercent(v, 1));
const share = (v: number | null) => (v === null ? "—" : `${Math.round(v)}%`);
const COLUMNS = ["IPOs", "Raised", "First-day close", "Closed above price", "Change to now", "Above price now"];

const FAQ = [
  { q: "What is the first-day close?", a: "The share's closing price on its first day of trading against the price paid in the IPO. We use the close because the opening price can last only minutes." },
  { q: "What does the middle IPO mean?", a: "Line the IPOs up by their change and take the one in the centre: half did better and half did worse. One share that doubled does not move it, as it would move an average." },
  { q: "Does heavy demand mean a good listing?", a: "The table by demand shows what happened in the past twelve months, nothing more. The next issue can go either way, and heavy demand also means fewer applicants receive shares." },
  { q: "Why are the amounts of the lead managers left out of a total?", a: "Large issues have several managers, and each counts the whole issue. Adding them up would count the same money more than once." },
];

function Groups({ caption, head, rows, limit }: { caption: string; head: string; rows: IpoGroup[]; limit?: number }) {
  return (
    <FactsTable
      caption={caption} head={head} columns={COLUMNS} limit={limit}
      rows={rows.map((g) => ({ key: g.key, name: g.name, cells: [g.count, formatCrore(g.raisedCr), change(g.firstDay), share(g.above), change(g.now), share(g.aboveNow)], values: [g.count, g.raisedCr, g.firstDay, g.above, g.now, g.aboveNow] }))}
    />
  );
}

function Extremes({ caption, issues }: { caption: string; issues: Ipo[] }) {
  return (
    <FactsTable
      caption={caption} captionShown head="IPO" columns={["First-day close", "Change to now"]}
      rows={issues.map((i) => ({
        key: i.slug, cells: [change(i.listing_day_close_gain_pct), change(i.gain_since_issue_pct)],
        name: <><Link to={`/ipo/${encodeURIComponent(i.slug)}`} className="font-medium underline-offset-4 hover:text-secondary hover:underline">{i.name}</Link><span className="block text-xs font-normal text-muted-foreground">{i.board === "sme" ? "SME" : "Main board"}, {shortDate(i.listing_date!)}</span></>,
      }))}
    />
  );
}

function Report({ issues }: { issues: Ipo[] }) {
  const all = groupOf("all", "All", issues);
  const { up, down } = firstDayExtremes(issues, EXTREMES);
  const managers = byManager(issues);
  return (
    <>
      <Figures label="IPOs over twelve months" columns={5} figures={[
        { label: "IPOs listed", value: all.count, note: "In the past 12 months" },
        { label: "Raised", value: formatCrore(all.raisedCr), note: "New shares and holders selling" },
        { label: "First-day close, middle IPO", value: change(all.firstDay), note: "Against the issue price" },
        { label: "Closed above the price", value: share(all.above), note: "On the first day" },
        { label: "Above the price now", value: share(all.aboveNow), note: "Where we have the latest close" },
      ]} />
      <Section id="months" title="Month by month" subtitle="By the month of listing. Changes are those of the middle IPO.">
        <Groups caption="IPOs by month of listing" head="Month" rows={byMonth(issues)} />
      </Section>
      <Section id="board" title="Main board and SME" subtitle="SME issues are smaller, and are bought and sold in large lots.">
        <Groups caption="IPOs by board" head="Board" rows={byBoard(issues)} />
      </Section>
      <Section id="demand" title="By demand" subtitle="How many times over the shares were applied for, all investors together.">
        <Groups caption="IPOs by times subscribed" head="Subscribed" rows={byDemand(issues)} />
      </Section>
      <Section id="extremes" title="Furthest on the first day" subtitle="Closing price of the first day against the issue price.">
        <div className="grid gap-5 lg:grid-cols-2"><Extremes caption="Rose most" issues={up} /><Extremes caption="Fell most" issues={down} /></div>
      </Section>
      {managers.length > 0 && (
        <Section id="managers" title="By lead manager" subtitle="Banks that managed four or more of these IPOs. An issue with several managers counts for each of them.">
          <Groups caption="IPOs by lead manager" head="Lead manager" rows={managers} limit={MANAGERS_SHOWN} />
        </Section>
      )}
    </>
  );
}

/** /ipo-statistics - a year of listed IPOs by month, board, demand and lead manager. */
export default function IpoStatisticsPage() {
  const query = useQuery({ queryKey: ["ipos"], queryFn: () => getIpos(), staleTime: STALE_MS, retry: 1 });
  const issues = useMemo(() => listedInYear(query.data ?? [], istToday()), [query.data]);
  const columns = [
    { header: "IPO", value: (i: Ipo) => i.name }, { header: "Board", value: (i: Ipo) => i.board }, { header: "Listed on", value: (i: Ipo) => i.listing_date }, { header: "Size, Rs crore", value: (i: Ipo) => i.issue_size_crore },
    { header: "Times subscribed", value: (i: Ipo) => i.subscription_total }, { header: "First-day close %", value: (i: Ipo) => i.listing_day_close_gain_pct?.toFixed(1) ?? null }, { header: "Change to now %", value: (i: Ipo) => i.gain_since_issue_pct?.toFixed(1) ?? null },
    { header: "Lead managers", value: (i: Ipo) => i.lead_managers?.join("; ") ?? null },
  ];
  return (
    <DataPageShell
      seoTitle="IPO Statistics: Listing Gains by Month, Demand and Manager"
      seoDescription="Every IPO that listed in India over twelve months, in numbers: how many, money raised, first-day closes, how many are above the issue price now, and by lead manager."
      path={PATH} title="IPO statistics" crumb="Statistics" trail={[{ name: "IPO Tracker", url: "/ipo" }]}
      description="A year of listed IPOs in numbers: money raised, first-day closes and where the shares stand now."
      faq={FAQ}
      actions={<DownloadCsv rows={issues} filename="ipo-statistics" columns={columns} />}
    >
      <Loaded query={query} empty={issues.length === 0} emptyText="The IPO figures are not available right now." height="h-[40rem]"><Report issues={issues} /></Loaded>
      <p className="mt-8 text-xs text-muted-foreground">
        Worked out from exchange closing prices and the details of each issue. Latest prices are not available for every share. Past listings say nothing certain about future ones, and this is not investment advice. See <Link to="/ipo" className="underline underline-offset-2">open and coming IPOs</Link> and{" "}
        <Link to="/calendar?show=ipos" className="underline underline-offset-2">IPO dates, with anchor lock-ins</Link>.
      </p>
    </DataPageShell>
  );
}
