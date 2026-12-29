import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { filedDay } from "@/lib/filing-facts";
import { isMarket, istDay, kindLabel, money, type TradeRow } from "@/lib/insider-trades-page";
import { webHref } from "@/lib/stock-disclosures";

const cell = "px-3 py-3 text-left align-top";
const link = "underline decoration-border underline-offset-4 hover:text-secondary";
const tap = "inline-flex min-h-11 items-center md:min-h-0";

function action(t: TradeRow): string {
  if (t.transaction === "pledge") return "Pledged";
  if (t.transaction === "revoke") return "Pledge released";
  if (t.transaction === "buy") return isMarket(t) ? "Bought" : "Got shares";
  if (t.transaction === "sell") return isMarket(t) ? "Sold" : "Gave up shares";
  return "Other change";
}

function Amount({ t }: { t: TradeRow }) {
  return (
    <td className={`stack-wide ${cell} tabular-nums`}>
      {!t.value && <p className="text-muted-foreground">Value not stated</p>}
      {!!t.value && t.check !== "far" && <p className="font-semibold">{money(t.value)}</p>}
      {!!t.value && t.check === "far" && <p>{`Filed value: ${money(t.value)}`}</p>}
      {!!t.quantity && <p className="text-xs text-muted-foreground">{`Number of securities: ${t.quantity.toLocaleString("en-IN")}`}</p>}
      {t.check === "far" && <p className="text-xs text-muted-foreground">Does not fit the share price, so not in the totals</p>}
      {t.check === "unchecked" && !!t.value && <p className="text-xs text-muted-foreground">No closing price to check it, so not in the totals</p>}
    </td>
  );
}

function Dates({ t }: { t: TradeRow }) {
  const range = t.traded_from && t.traded_to && t.traded_from !== t.traded_to;
  return (
    <td className={`${cell} tabular-nums`}>
      {t.traded_to && <p>{range ? `${filedDay(t.traded_from!)} to ${filedDay(t.traded_to)}` : filedDay(t.traded_to)}</p>}
      <p className={t.traded_to ? "text-xs text-muted-foreground" : ""}>{`Disclosed ${filedDay(istDay(t.disclosed_at))}`}</p>
    </td>
  );
}

function Row({ t }: { t: TradeRow }) {
  const href = webHref(t.xbrl_url);
  return (
    <tr className="border-t">
      <th scope="row" className={`${cell} px-4 font-medium`}>
        <Link to={`/stock/${encodeURIComponent(t.symbol)}`} translate="no" className={`${tap} ${link}`}>{t.company}</Link>
      </th>
      <td className={cell}><p>{kindLabel(t.category)}</p></td>
      <td className={cell}>
        <p className="font-medium">{action(t)}</p>
        {t.mode && <p className="text-xs text-muted-foreground">{t.mode}</p>}
        {t.security && !/^equity/i.test(t.security) && <p className="text-xs text-muted-foreground">{t.security}</p>}
      </td>
      <Amount t={t} />
      <Dates t={t} />
      <td className={cell}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Filing about ${t.company}`} className={`${tap} ${link}`}>Filing</a> : <span className="text-muted-foreground">Not linked</span>}
      </td>
    </tr>
  );
}

/** Disclosed insider trades, one row each. Cards on a phone. */
export default function TradesTable({ rows }: { rows: readonly TradeRow[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Disclosed insider trades, newest first</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{["Company", "Who", "What happened", "Value and number", "Dates", "Document"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-left font-medium first:px-4">{h}</th>)}</tr>
        </thead>
        <tbody>{rows.map((t) => <Row key={t.disclosure_id} t={t} />)}</tbody>
      </table>
    </Card>
  );
}
