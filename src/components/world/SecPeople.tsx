import { ExternalLink } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable from "@/components/world/FactsTable";
import { InsiderDealing } from "@/components/world/CompanyProfile";
import { shortDate } from "@/lib/market-data";
import { dealingTotals, getInsiders, type ChiefPay, type DealingTotal, type PayYear, type Stake, type Trade } from "@/lib/sec-people";
import { bigDollars, plain, type Profile } from "@/lib/world-instruments";

const HOUR = 3_600_000;
const TRADES_SHOWN = 12;
const MILLION = 1e6;
const whole = (n: number): string => Math.round(n).toLocaleString("en-US");
function dollars(n: number | null): string {
  if (n === null) return "—";
  const size = Math.abs(n);
  return `${n < 0 ? "−" : ""}${size >= MILLION ? bigDollars(size) : `$${whole(size)}`}`;
}
const small = "block text-xs font-normal text-muted-foreground";
const formUrl = (cik: number, accession: string): string => `https://www.sec.gov/Archives/edgar/data/${cik}/${accession.replaceAll("-", "")}/${accession}-index.htm`;
const outside = { target: "_blank", rel: "noopener noreferrer" } as const;

/** "Sold: 1,234,567 shares worth $1.2 billion, by 9 people. 85% of them under plans set up in advance." */
function totalSentence({ kind, people, shares, value, unpriced, planned }: DealingTotal): string {
  const worth = value > 0 ? ` worth ${dollars(value)}` : "", by = people === 1 ? "one person" : `${people} people`;
  const without = unpriced > 0 && value > 0 ? ` The worth leaves out ${unpriced === 1 ? "one deal whose form gives" : `${unpriced} deals whose forms give`} no usable price.` : "";
  const plan = kind === "sold" && planned !== null && planned >= 1 ? ` ${plain(planned, "%", 0)} of the shares went under plans set up in advance.` : "";
  return `${kind === "bought" ? "Bought" : "Sold"}: ${whole(shares)} shares${worth}, by ${by}.${plan}${without}`;
}

function TradesTable({ name, cik, trades }: { name: string; cik: number; trades: Trade[] }) {
  return (
    <FactsTable
      caption={`Shares of ${name} its insiders bought and sold, newest first`} head="Person" columns={["Date", "Did", "Shares", "Price", "Worth"]} limit={TRADES_SHOWN}
      rows={trades.map((t) => ({
        key: `${t.accession}-${t.traded}-${t.kind}`,
        name: <>{t.name}{t.role && <span className={small}>{t.role}</span>}{t.also > 0 && <span className={small}>{`also reported by ${t.also} more`}</span>}</>,
        cells: [
          <a key="form" href={formUrl(cik, t.accession)} {...outside} className="whitespace-nowrap underline underline-offset-4 hover:text-secondary">{shortDate(t.traded)}<span className="sr-only"> (the form, opens in a new tab)</span></a>,
          <>{t.kind === "bought" ? "Bought" : "Sold"}{t.planned && <span className={small}>planned</span>}</>,
          whole(t.shares), t.price === null ? "—" : `$${t.price.toFixed(2)}`, dollars(t.value),
        ],
      }))}
    />
  );
}

/** A year of insiders' own purchases and sales. Yahoo's shorter list stands in until the forms have been read. */
export function Insiders({ name, cik, profile }: { name: string; cik: number; profile: Profile | null }) {
  const { data, isLoading } = useQuery({ queryKey: ["sec-insiders", cik], queryFn: () => getInsiders(cik), staleTime: HOUR, retry: 1 });
  if (isLoading) return null;
  if (!data) return profile && <InsiderDealing profile={profile} inDollars />;
  return (
    <section aria-labelledby="insiders" className="mt-12 scroll-mt-28">
      <SectionHeading id="insiders" title="Insiders' own dealing" subtitle="Shares that directors, senior managers and holders of a tenth or more bought or sold on the market in the past year." />
      {data.trades.length === 0 ? <p className="mt-4 text-sm">No purchase or sale in the forms read, which run to {shortDate(data.until)}.</p> : (
        <>
          <ul className="mt-4 max-w-3xl space-y-1 text-sm">{dealingTotals(data.trades).map((t) => <li key={t.kind}>{totalSentence(t)}</li>)}</ul>
          <div className="mt-4"><TradesTable name={name} cik={cik} trades={data.trades} /></div>
        </>
      )}
      <p className="mt-2 max-w-3xl text-xs text-muted-foreground">From form 4, which insiders file with the US Securities and Exchange Commission within two business days. Forms filed up to {shortDate(data.until)}. Shares received as pay, gifts, options used and corrected forms are left out. &ldquo;Planned&rdquo; means sold or bought under a plan set up in advance. A deal that related holders each report is counted once. A dash means the form gives no price, or one that cannot be right. A company added to this site within the past year may lack its earlier forms.</p>
    </section>
  );
}

const names = (chiefs: ChiefPay[]): string => chiefs.flatMap((c) => c.name ?? []).join(", ");
const each = (chiefs: ChiefPay[], of: (c: ChiefPay) => number | null) => chiefs.map((c, i) => <span key={i} className="block whitespace-nowrap">{dollars(of(c))}</span>);

/** What the chief executive was paid each year, beside what shareholders earned. */
export function ChiefExecutivePay({ name, years }: { name: string; years: PayYear[] }) {
  const growth = years.find((y) => y.holder !== null), first = years.at(-1)!;
  const start = new Date(Date.parse(first.end) - 365 * 86_400_000).toISOString().slice(0, 10);
  return (
    <section aria-labelledby="pay" className="mt-12 scroll-mt-28">
      <SectionHeading id="pay" title="What the chief executive is paid" subtitle="From the papers for its yearly shareholder meeting." />
      <div className="mt-4">
        <FactsTable
          caption={`Pay of the chief executive of ${name} by year`} head="Year to" columns={["Chief executive's pay", "The same at later share prices", "Other top managers, on average", "$100 in the shares became"]}
          rows={years.map((y) => ({ key: y.end, name: <>{shortDate(y.end)}{names(y.chiefs) && <span className={small}>{names(y.chiefs)}</span>}</>, cells: [each(y.chiefs, (c) => c.total), each(y.chiefs, (c) => c.paid), dollars(y.others), y.holder === null ? "—" : `$${y.holder.toFixed(0)}`] }))}
        />
      </div>
      <p className="mt-2 max-w-3xl text-xs text-muted-foreground">Pay is salary, bonus and shares, the shares at their price on the day they were given. The second column values the same shares as they moved later; the regulator calls it &ldquo;compensation actually paid&rdquo;, and it can be negative.{growth && ` The last column is $100 put into the shares about ${shortDate(start)}, with dividends.`} More than one figure in a year means more than one person held the post.</p>
    </section>
  );
}

/** Holders above 5%, by their own newest form. */
export function LargeHolders({ name, stakes }: { name: string; stakes: Stake[] }) {
  return (
    <section aria-labelledby="large-holders" className="mt-12 scroll-mt-28">
      <SectionHeading id="large-holders" title="Holders of more than 5%" subtitle="By the newest form each has filed with the US regulator." />
      <div className="mt-4">
        <FactsTable
          caption={`Holders of more than 5% of ${name}, largest first`} head="Holder" stack columns={["Share of the company", "Shares", "Held on"]}
          rows={stakes.map((s) => ({
            key: s.accession, share: s.percent,
            name: <><a href={s.url} {...outside} className="inline-flex items-center gap-1 underline underline-offset-4 hover:text-secondary">{s.holder}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-label="(opens in a new tab)" /></a>{s.active && <span className={small}>may seek influence (form 13D)</span>}</>,
            cells: [plain(s.percent, "%"), s.shares === null ? "—" : whole(s.shares), s.as_of ? shortDate(s.as_of) : `filed ${shortDate(s.filed)}`],
          }))}
        />
      </div>
      <p className="mt-2 max-w-3xl text-xs text-muted-foreground">A holder files again only when its share changes noticeably, so the dates differ. Forms from the past two years, and none from before December 2024, when they became readable data: a holder whose newest form is older is missing here. The share is of one class of stock, as the holder worked it out; related holders may each report the same shares.</p>
    </section>
  );
}
