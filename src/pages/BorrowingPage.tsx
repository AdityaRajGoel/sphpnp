import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv from "@/components/DownloadCsv";
import { Figure, Loaded, Section } from "@/components/economy/parts";
import { Card } from "@/components/ui/card";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { useStackTable } from "@/hooks/use-stack-table";
import { loadFundingBoard, loadLendingBoard, type FundedStock, type LoanRow } from "@/lib/borrowing";
import { signedNumber } from "@/lib/format-market";
import { shareCount, shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { shortRupees } from "@/lib/stock-disclosures";

const STALE_MS = 60 * 60_000;
const LISTED = 50;
/** The exchange files amounts in lakh. */
const LAKH = 100_000;
/** Below ₹10 crore a single buyer moves the week's change by half. */
const LEAST_FOR_CHANGE = 1_000;

const FAQ = [
  { q: "What is the margin trading facility?", a: "A buyer pays part of the price of a share and the broker lends the rest, for interest. The shares stay pledged until the loan is repaid. NSE publishes what is still owed against each stock, one trading day behind." },
  { q: "Does more borrowed money mean a price will rise?", a: "No. It says how much of the buying was done on loans. When prices fall, borrowers can be asked for more money or have their shares sold, so a large loan book cuts both ways." },
  { q: "What does it mean when a share is lent?", a: "A holder lends it through the exchange for a fee and gets it back on a set day. Borrowers use the shares to deliver on a sale, or against a position in futures or options." },
  { q: "Why do some shares cost far more to borrow?", a: "The fee is settled between lenders and borrowers. It goes up when few holders lend and many want to borrow, or when the return day is far off. Compare fees for the same return day." },
];

type View = "amount" | "up" | "down";
const VIEWS: { id: View; label: string }[] = [{ id: "amount", label: "Most borrowed" }, { id: "up", label: "Up most in a week" }, { id: "down", label: "Down most in a week" }];

function ranked(stocks: FundedStock[], view: View): FundedStock[] {
  if (view === "amount") return stocks.slice(0, LISTED);
  const moved = stocks.filter((s): s is FundedStock & { change: number } => s.change !== null && s.amount >= LEAST_FOR_CHANGE && (view === "up" ? s.change > 0 : s.change < 0));
  return moved.sort((a, b) => (view === "up" ? b.change - a.change : a.change - b.change)).slice(0, LISTED);
}

const StockCell = ({ symbol }: { symbol: string }) => (
  <th scope="row" className="sticky left-0 z-[1] bg-card px-3 text-left font-normal">
    <Link to={`/stock/${encodeURIComponent(symbol)}`} className="font-semibold underline-offset-2 hover:text-secondary hover:underline">{symbol}</Link>
  </th>
);
const HEAD = "num bg-muted px-3";
const FIRST = "sticky left-0 z-[3] bg-muted px-3 text-left";

function FundedTable({ rows, caption }: { rows: FundedStock[]; caption: string }) {
  const ref = useStackTable();
  return (
    <Card className="max-h-[60vh] overflow-auto p-0 [contain:paint]">
      <table ref={ref} className="stack-table data-table w-full min-w-[30rem] text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-[2]"><tr>
          <th scope="col" className={FIRST}>Stock</th><th scope="col" className={HEAD}>Amount lent</th>
          <th scope="col" className={HEAD}>Shares</th><th scope="col" className={HEAD}>Shares, over a week</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.symbol}>
            <StockCell symbol={r.symbol} />
            <td className="num px-3">{shortRupees(r.amount * LAKH)}</td>
            <td className="num px-3">{shareCount(r.shares)}</td>
            <td className="num px-3">{r.change === null ? "—" : signedNumber(r.change, 1, "%")}</td>
          </tr>
        ))}</tbody>
      </table>
    </Card>
  );
}

function LentTable({ rows, caption }: { rows: LoanRow[]; caption: string }) {
  const ref = useStackTable();
  return (
    <Card className="max-h-[60vh] overflow-auto p-0 [contain:paint]">
      <table ref={ref} className="stack-table data-table w-full min-w-[38rem] text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-[2]"><tr>
          <th scope="col" className={FIRST}>Stock</th><th scope="col" className={HEAD}>Go back on</th><th scope="col" className={HEAD}>Shares lent</th>
          <th scope="col" className={HEAD}>Worth</th><th scope="col" className={HEAD}>Fee a share</th><th scope="col" className={HEAD}>Fee, % of price</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={`${r.symbol}-${r.returns_on}`}>
            <StockCell symbol={r.symbol} />
            <td className="num px-3">{shortDate(r.returns_on)}</td>
            <td className="num px-3">{shareCount(r.shares)}</td>
            <td className="num px-3">{r.worth === null ? "—" : shortRupees(r.worth)}</td>
            <td className="num px-3">₹{r.fee.toFixed(2)}</td>
            <td className="num px-3">{r.feePct === null ? "—" : `${r.feePct.toFixed(2)}%`}</td>
          </tr>
        ))}</tbody>
      </table>
    </Card>
  );
}

const fundedColumns = [
  { header: "Symbol", value: (r: FundedStock) => r.symbol }, { header: "Amount (Rs lakh)", value: (r: FundedStock) => r.amount },
  { header: "Shares", value: (r: FundedStock) => r.shares }, { header: "Change in shares over a week %", value: (r: FundedStock) => r.change?.toFixed(2) ?? null },
];

/** /markets/borrowing: shares bought with money a broker lent, and shares lent to others, stock by stock. */
export default function BorrowingPage() {
  const live = !isPrerender();
  const [view, setView] = useState<View>("amount");
  const funding = useQuery({ queryKey: ["funding-board"], queryFn: loadFundingBoard, staleTime: STALE_MS, enabled: live });
  const lending = useQuery({ queryKey: ["lending-board"], queryFn: loadLendingBoard, staleTime: STALE_MS, enabled: live });
  const rows = useMemo(() => ranked(funding.data?.stocks ?? [], view), [funding.data, view]);
  const board = funding.data, lent = lending.data;
  const label = VIEWS.find((v) => v.id === view)!.label;
  return (
    <DataPageShell
      seoTitle="Margin Funding and Share Lending by Stock, NSE"
      seoDescription="Which NSE stocks are held with borrowed money, how that changed in a week, and which shares are lent out and at what fee. From NSE's daily files."
      path="/markets/borrowing" title="Borrowed money and borrowed shares" crumb="Borrowing"
      description="How much brokers have lent against each stock, and which shares their holders lend out for a fee."
      faq={FAQ}
      actions={<DownloadCsv rows={board?.stocks ?? []} filename="nse-margin-funding" columns={fundedColumns} />}
    >
      <Section id="funded" title="Shares bought with borrowed money" subtitle="What buyers still owe their brokers under the margin trading facility.">
        <Loaded live={live} query={funding} empty={!board} emptyText="Figures appear after the first collection from NSE." height="h-[34rem]">
          {board && <>
            <div className="mb-4 grid gap-3 sm:grid-cols-3">
              <Figure label="Owed across all stocks" value={shortRupees(board.closing * LAKH)} note={`at the end of ${shortDate(board.as_of)}`} />
              <Figure label="Change on the day" value={`${board.closing >= board.opening ? "+" : ""}${shortRupees((board.closing - board.opening) * LAKH)}`} />
              <Figure label="Stocks" value={board.stocks.length.toLocaleString("en-IN")} note="with a loan against them" />
            </div>
            <div role="group" aria-label="Ranking" className={`${segmentTrack} mb-3`}>
              {VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} className={segmentItem(view === v.id)}>{v.label}</button>)}
            </div>
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">The week before is not held yet, so there is no change to show.</p> : <FundedTable rows={rows} caption={`${label}, ${shortDate(board.as_of)}`} />}
            <p className="mt-2 text-xs text-muted-foreground">
              Source: NSE margin trading file · as of {shortDate(board.as_of)}{board.since ? `, change since ${shortDate(board.since)}` : ""}. The list shows {LISTED} stocks at most. Changes are listed for stocks with at least ₹10 crore lent, and not across a split or bonus. The file lists {board.stocks.length.toLocaleString("en-IN")} stocks; the download has them all.
            </p>
          </>}
        </Loaded>
      </Section>
      <Section id="lent" title="Shares lent out" subtitle="Lent through the exchange on the last trading day, largest by worth first. A share can have more than one day to go back on.">
        <Loaded live={live} query={lending} empty={!lent?.rows.length} emptyText="Figures appear after the first collection from NSE." height="h-96">
          {lent && <>
            <LentTable rows={lent.rows} caption={`Shares lent on ${shortDate(lent.as_of)}`} />
            <p className="mt-2 text-xs text-muted-foreground">Source: NSE securities lending file · as of {shortDate(lent.as_of)}. The fee is the day&apos;s average for holding a share until the day it goes back.</p>
          </>}
        </Loaded>
      </Section>
      <p className="mt-10 text-xs text-muted-foreground">Information only, not investment advice or a recommendation to buy or sell any security. See also <Link to="/markets/delivery" className="underline underline-offset-4 hover:text-secondary">most active stocks and delivery</Link> and <Link to="/surveillance" className="underline underline-offset-4 hover:text-secondary">surveillance lists</Link>.</p>
    </DataPageShell>
  );
}
