import { Block, Change, CompanyLine, DayTable, Note } from "@/components/daily/parts";
import { MOVE_FLOOR_CR, UNUSUAL_FLOOR_CR, UNUSUAL_TIMES, type DailyData, type ExtremeLine, type StockLine } from "@/lib/daily-edition";
import { crore2, fixed2 } from "@/lib/format-market";

const HEAD = ["Company", "Change", "Traded value"];
const closed = (price: number) => `Close ₹${fixed2(price)}`;
/** Said under both lists that carry filings. */
const BESIDE = "The lines under a company are its own filings, results and large deals from the previous close to the end of the day. They are not given as the reason for a move.";

type Notices = DailyData["notices"];
const stockRows = (lines: StockLine[], notices: Notices) => lines.map((s) => ({ key: s.symbol, name: <CompanyLine symbol={s.symbol} name={s.name} note={closed(s.close)} notices={notices?.[s.symbol]} />, cells: [<Change pct={s.changePct} />, crore2(s.valueCr)] }));

const Stocks = ({ caption, lines, notices, empty }: { caption: string; lines: StockLine[]; notices: Notices; empty: string }) =>
  lines.length === 0 ? <Note>{empty}</Note> : <DayTable caption={caption} head={HEAD} rows={stockRows(lines, notices)} />;

export function Movers({ data, on }: { data: DailyData; on: string }) {
  return (
    <Block
      title="Rises, falls and most traded"
      source={`Source: NSE's daily price file for ${on}, companies in the EQ and BE series. Rises and falls count only stocks with at least ₹${MOVE_FLOOR_CR} crore traded. Left out of them: bonus, split, rights and demerger dates, new listings, and moves beyond 25%. ${BESIDE}`}
      more={{ to: "/market-pulse", label: "Market Pulse" }}
    >
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Stocks caption="Biggest rises" lines={data.gainers} notices={data.notices} empty="No rises to list for this day." />
        <Stocks caption="Biggest falls" lines={data.losers} notices={data.notices} empty="No falls to list for this day." />
        <div className="min-w-0 lg:max-xl:col-span-2"><Stocks caption="Highest traded value" lines={data.traded} notices={data.notices} empty="Traded values for this day are not out yet." /></div>
      </div>
    </Block>
  );
}

export function Unusual({ data, on }: { data: DailyData; on: string }) {
  const { count, list } = data.unusual;
  return (
    <Block
      title="Unusual trading"
      source={`Source: NSE's daily price files to ${on}. Traded value against the stock's own average over the 20 sessions before, with at least 15 of them traded and ₹${UNUSUAL_FLOOR_CR} crore on the day. It says how much was traded, not why. ${BESIDE}`}
      more={{ to: "/screens", label: "Screens" }}
    >
      {count === 0 ? <Note>{`No company traded ${UNUSUAL_TIMES} times its usual value on this day.`}</Note> : (
        <DayTable
          caption={count > list.length ? `${list.length} of ${count} companies that traded ${UNUSUAL_TIMES} times their usual value or more` : `Companies that traded ${UNUSUAL_TIMES} times their usual value or more`}
          head={["Company and day's change", "Times usual", "Traded value"]}
          rows={list.map((u) => ({ key: u.symbol, name: <CompanyLine symbol={u.symbol} name={u.name} note={<Change pct={u.changePct} />} notices={data.notices?.[u.symbol]} />, cells: [`${u.times.toFixed(1)}×`, crore2(u.valueCr)] }))}
        />
      )}
    </Block>
  );
}

const extremeRows = (lines: ExtremeLine[]) => lines.map((s) => ({ key: s.symbol, name: <CompanyLine {...s} note={closed(s.close)} />, cells: [crore2(s.valueCr)] }));

export function Extremes({ data, on }: { data: DailyData; on: string }) {
  const e = data.extremes;
  const sides = e ? [{ caption: `New 52-week highs: ${e.highs.toLocaleString("en-IN")}`, lines: e.highList }, { caption: `New 52-week lows: ${e.lows.toLocaleString("en-IN")}`, lines: e.lowList }] : [];
  return (
    <Block
      title="New 52-week highs and lows"
      source={`Source: NSE's daily price files to ${on}, with bonuses and splits adjusted. A high or low is the day's traded price passing that of the 52 weeks before. Stocks with less than about a year of prices, or a rights issue or demerger in it, are not counted, so NSE's own count can be higher.`}
      more={{ to: "/52-week-tracker", label: "52-week tracker" }}
    >
      {!e ? <Note>There is not yet a year of stored prices behind this day.</Note> : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {sides.map((s) => s.lines.length === 0 ? <Note key={s.caption}>{s.caption}</Note>
            : <DayTable key={s.caption} caption={s.caption} head={["Company, most traded first", "Traded value"]} rows={extremeRows(s.lines)} />)}
        </div>
      )}
    </Block>
  );
}
