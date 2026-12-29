import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Block, Change, DayTable, linkStyle, Note } from "@/components/daily/parts";
import { crores, longShare, type DailyData, type IndexLine, type Side } from "@/lib/daily-edition";
import { crore2, fixed2 } from "@/lib/format-market";
import { shortDate } from "@/lib/market-data";
import { indexBySlug, listSlug } from "@/lib/market-lists";

/** Every index with a page of its own opens it. The daily file says "Nifty Healthcare Index", the lists "NIFTY HEALTHCARE". */
function IndexName({ name }: { name: string }) {
  const slug = listSlug(name.replace(/ Index$/, ""));
  return indexBySlug(slug) ? <Link to={`/indices/${slug}`} className={linkStyle}>{name}</Link> : <>{name}</>;
}
const indexRows = (lines: IndexLine[]) => lines.map((i) => ({ key: i.name, name: <IndexName name={i.name} />, cells: [fixed2(i.close), <Change pct={i.changePct} />] }));
const INDEX_HEAD = ["Index", "Close", "Change"];

export function Indices({ data, on }: { data: DailyData; on: string }) {
  return (
    <Block title="Indices and breadth" source={`Sources: NSE's daily index file and daily price file for ${on}. The count covers the EQ and BE series, each close set against the previous close in the same file.`} more={{ to: "/indices", label: "All indices" }}>
      {data.indices.length === 0 && data.sectors.length === 0 ? <div className="space-y-4"><Note>Index closes for this day are not out yet.</Note><Breadth data={data} /></div> : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            {data.indices.length > 0 && <DayTable caption="Main indices" head={INDEX_HEAD} rows={indexRows(data.indices)} />}
            <Breadth data={data} />
          </div>
          {data.sectors.length > 0 && <DayTable caption="Sector indices, by the day's change" head={INDEX_HEAD} rows={indexRows(data.sectors)} />}
        </div>
      )}
    </Block>
  );
}

function Breadth({ data: { breadth: b } }: { data: DailyData }) {
  if (!b) return <Note>Advance and decline counts for this day are not out yet.</Note>;
  const parts = [{ label: "Rose", n: b.advances, bar: "bg-gain" }, { label: "Fell", n: b.declines, bar: "bg-destructive" }, { label: "Unchanged", n: b.unchanged, bar: "bg-muted-foreground/40" }];
  return (
    <Card className="p-4">
      <h3 className="text-sm font-semibold">Stocks that rose and fell</h3>
      <div aria-hidden="true" className="mt-3 flex h-2 gap-px overflow-hidden rounded-full">{parts.map((p) => <span key={p.label} className={p.bar} style={{ flexGrow: p.n }} />)}</div>
      <dl className="mt-3 grid grid-cols-3 gap-3">
        {parts.map((p) => <div key={p.label}><dt className="text-xs text-muted-foreground">{p.label}</dt><dd className="text-xl font-semibold tabular-nums">{p.n.toLocaleString("en-IN")}</dd></div>)}
      </dl>
    </Card>
  );
}

const cashRow = (name: string, side: Side) => {
  const net = side.buy - side.sell;
  return { key: name, name, cells: [crore2(side.buy), crore2(side.sell), <span>{net > 0 ? "Net buying " : net < 0 ? "Net selling " : ""}{crore2(Math.abs(net))}</span>] };
};

function MonthSoFar({ month }: { month: NonNullable<DailyData["flows"]["month"]> }) {
  const line = (who: string, net: number | null) => net !== null && <li>{`${who}: net ${net >= 0 ? "buying" : "selling"} of ${crores(net)}`}</li>;
  return (
    <Card className="p-4 text-sm">
      <h3 className="font-semibold">{`Month so far, to ${shortDate(month.through)}`}</h3>
      <ul className="mt-1.5 space-y-1 tabular-nums">{line("Foreign investors (FII)", month.fiiNet)}{line("Domestic institutions (DII)", month.diiNet)}</ul>
      <p className="mt-1.5 text-xs text-muted-foreground">{month.sessions === 1 ? "1 session with figures." : `${month.sessions} sessions with figures.`}</p>
    </Card>
  );
}

function FuturesShare({ futures }: { futures: DailyData["fiiFutures"] }) {
  if (!futures) return <Note>FII index futures positions for this day are not out yet.</Note>;
  const share = longShare(futures);
  return (
    <Card className="p-4 text-sm">
      <h3 className="font-semibold">FII index futures</h3>
      <p className="mt-1.5">{`Long contracts were ${share.now.toFixed(1)}% of their open index futures.`}</p>
      {share.before !== null && <p className="mt-1 text-muted-foreground">{`It was ${share.before.toFixed(1)}% on ${shortDate(share.beforeDate)}.`}</p>}
    </Card>
  );
}

export function Money({ data, on }: { data: DailyData; on: string }) {
  const { fii, dii, month } = data.flows;
  const rows = [fii && cashRow("Foreign investors (FII)", fii), dii && cashRow("Domestic institutions (DII)", dii)].filter((r): r is Exclude<typeof r, null> => !!r);
  return (
    <Block title="Money" source={`Sources: NSE's provisional FII and DII cash-market figures and its participant-wise open interest, for ${on}.`} more={{ to: "/fii-dii-data", label: "FII and DII history" }}>
      <div className="space-y-4">
        {rows.length === 0 ? <Note>FII and DII cash figures for this day are not out yet.</Note> : <DayTable caption="Cash market" head={["Who", "Bought", "Sold", "Net"]} rows={rows} />}
        <div className="grid items-start gap-4 sm:grid-cols-2">
          {month && <MonthSoFar month={month} />}
          <FuturesShare futures={data.fiiFutures} />
        </div>
      </div>
    </Block>
  );
}
