import { Link } from "react-router-dom";
import { Block, Company, DayTable, Long, Note, linkStyle } from "@/components/daily/parts";
import { SMALLEST_SHARE } from "@/lib/company-events";
import { comingWeek, type DailyData, type Filed } from "@/lib/daily-edition";
import { crore2 } from "@/lib/format-market";
import { shortDay } from "@/lib/ist";
import { shortDate } from "@/lib/market-data";
import { companyName } from "@/lib/names";
import { shortRupees } from "@/lib/stock-disclosures";

const Sources = ({ url }: { url: string }) => (/^https?:\/\//.test(url) ? <a href={url} target="_blank" rel="noopener noreferrer" className={linkStyle}>Filing</a> : <>—</>);
const share = (pct: number | null, yearEnd: string | null) => (pct === null || !yearEnd ? "—" : `${pct < SMALLEST_SHARE ? `Under ${SMALLEST_SHARE}` : pct.toFixed(pct < 10 ? 1 : 0)}% of sales to ${shortDate(yearEnd)}`);
const announced = (f: Filed, one: string, many: string) =>
  `${f.count === 1 ? `1 ${one}` : `${f.count} ${many}`}${f.amount !== null ? `, ${f.valued} with a value, ${shortRupees(f.amount)} in all` : ""}`;
const top = (f: Filed, label: string) => (f.count > f.list.length ? `${label}, largest ${f.list.length}` : label);

export function FiledToday({ data, on }: { data: DailyData; on: string }) {
  const { orders, acquisitions } = data;
  return (
    <Block title="Orders and acquisitions filed" source={`Source: companies' announcements to NSE filed on ${on}. An order announced again counts once; a lowest bid is not an order yet.`} more={{ to: "/orders-and-deals", label: "Orders and deals" }}>
      <div className="space-y-4">
        {orders.count === 0 ? <Note>No order announcements for this day are on record.</Note> : (
          <DayTable caption={top(orders, announced(orders, "order", "orders"))} head={["Company", "Customer", "Value", "Size", "Source"]}
            rows={orders.list.map((o, i) => ({ key: `${o.symbol}-${i}`, name: <Company {...o} />, cells: [o.party ? <Long>{companyName(o.party)}</Long> : "Not named", o.amount === null ? "Not given" : shortRupees(o.amount), share(o.salesPct, o.yearEnd), <Sources url={o.url} />] }))} />
        )}
        {acquisitions.count === 0 ? <Note>No acquisition announcements for this day are on record.</Note> : (
          <DayTable caption={top(acquisitions, announced(acquisitions, "acquisition", "acquisitions"))} head={["Company", "Buying", "Value", "Source"]}
            rows={acquisitions.list.map((a, i) => ({ key: `${a.symbol}-${i}`, name: <Company {...a} />, cells: [a.party ? <Long>{companyName(a.party)}</Long> : "Not named", a.amount === null ? "Not given" : shortRupees(a.amount), <Sources url={a.url} />] }))} />
        )}
      </div>
    </Block>
  );
}

export function DealsAndResults({ data, on }: { data: DailyData; on: string }) {
  const { deals, results } = data;
  return (
    <>
      <Block title="Bulk and block deals" source={`Source: NSE's bulk and block deal files for ${on}. Each side of a deal is reported on its own line.`} more={{ to: "/bulk-block-deals", label: "All deals" }}>
        {deals.list.length === 0 ? <Note>No bulk or block deals are on record for this day.</Note> : (
          <DayTable caption={`Largest by value. Lines on record: ${deals.bulk} bulk, ${deals.block} block.`} head={["Company", "Client", "Side", "Type", "Value"]}
            rows={deals.list.map((d, i) => ({ key: `${d.symbol}-${i}`, name: <Company {...d} />, cells: [<Long>{d.client ?? "—"}</Long>, d.side === "buy" ? "Bought" : d.side === "sell" ? "Sold" : "—", d.kind === "bulk" ? "Bulk" : "Block", crore2(d.valueCr)] }))} />
        )}
      </Block>
      <Block title="Results filed" source={`Source: companies' financial results filed with NSE on ${on}, India time.`} more={{ to: "/results-calendar", label: "Results calendar" }}>
        {results.count === 0 ? <Note>No results filings for this day are on record.</Note> : (
          <DayTable caption={results.count > results.list.length ? `${results.count} companies; the ${results.list.length} most traded` : results.count === 1 ? "1 company" : `${results.count} companies`} head={["Company", "Period ended"]}
            rows={results.list.map((r) => ({ key: r.symbol, name: <Company {...r} />, cells: [r.periodEnd ? shortDate(r.periodEnd) : "—"] }))} />
        )}
      </Block>
    </>
  );
}

export function ComingUp({ data, date }: { data: DailyData; date: string }) {
  const { days, events, ipos } = comingWeek(data.coming, date);
  const range = `${shortDay(days[0])} to ${shortDate(days[days.length - 1])}`;
  return (
    <Block title="Coming up" source={`Source: NSE and BSE meeting calendars and the IPO calendar, as scheduled when this page was last updated. Five trading days, ${range}.`} more={{ to: "/results-calendar", label: "Full calendar" }}>
      <div className="space-y-4">
        {events.length === 0 ? <Note>No company meetings are on record for these days.</Note> : (
          <DayTable caption="Board meetings and company events" head={["Date", "Results due", "Other events", "Among them"]}
            rows={events.map((e) => ({ key: e.date, name: shortDate(e.date), cells: [e.results, e.other, e.names.length === 0 ? "—" : (
              <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">{e.names.slice(0, 4).map((n) => <Company key={n.symbol} {...n} />)}</span>)] }))} />
        )}
        {ipos.length === 0 ? <Note>No IPO opens or closes on these days.</Note> : (
          <DayTable caption="IPOs opening or closing" head={["Company", "Market", "Opens", "Closes"]}
            rows={ipos.map((i) => ({ key: i.slug, name: <Link to={`/ipo/${i.slug}`} translate="no" className={linkStyle}>{i.name}</Link>, cells: [i.board === "sme" ? "SME" : "Main board", shortDate(i.open), shortDate(i.close)] }))} />
        )}
      </div>
    </Block>
  );
}
