import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { filedDay } from "@/lib/filing-facts";
import { filedDate, holderLabel, SIDE_TEXT, stake, stakeBefore, type Change } from "@/lib/large-holders";
import { webHref } from "@/lib/stock-disclosures";

const cell = "px-3 py-3 text-left align-top";
const link = "underline decoration-border underline-offset-4 hover:text-secondary";

function Stake({ c }: { c: Change }) {
  const before = stakeBefore(c);
  return (
    <td className={`${cell} tabular-nums`}>
      {before !== null && c.pct_after !== null && <p className="font-semibold">{`${stake(before)} → ${stake(c.pct_after)}`}</p>}
      {before === null && c.pct_after !== null && <p className="font-semibold">{`${stake(c.pct_after)} after`}</p>}
      {!!c.pct && <p className="text-xs text-muted-foreground">{`${Number(c.pct.toFixed(2))} points changed`}</p>}
      {!c.pct && c.pct_after === null && <p className="text-muted-foreground">Not stated</p>}
    </td>
  );
}

function Dates({ c }: { c: Change }) {
  const range = c.from_date && c.to_date && c.from_date !== c.to_date;
  return (
    <td className={`${cell} tabular-nums`}>
      {c.to_date && <p>{range ? `${filedDay(c.from_date!)} to ${filedDay(c.to_date)}` : filedDay(c.to_date)}</p>}
      <p className="text-xs text-muted-foreground">{`Filed ${filedDay(filedDate(c.filed_at))}`}</p>
    </td>
  );
}

function Row({ c, showCompany }: { c: Change; showCompany: boolean }) {
  const href = webHref(c.document_url);
  return (
    <tr className="border-t">
      {showCompany && (
        <th scope="row" className={`${cell} px-4 font-medium`}>
          <Link to={`/stock/${encodeURIComponent(c.symbol)}`} translate="no" className={`inline-flex min-h-11 items-center md:min-h-0 ${link}`}>{c.company}</Link>
        </th>
      )}
      <td className={`stack-wide ${cell}`}>
        <p translate={c.holder ? "no" : undefined} className="font-medium">{holderLabel(c)}</p>
        {c.holder && c.promoter && <p className="text-xs text-muted-foreground">Promoter</p>}
      </td>
      <td className={cell}>
        <p>{SIDE_TEXT[c.side]}</p>
        {c.mode && <p className="text-xs text-muted-foreground">{c.mode}</p>}
      </td>
      <Stake c={c} />
      <Dates c={c} />
      <td className={cell}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Filing by ${holderLabel(c)} about ${c.company}`} className={`inline-flex min-h-11 items-center md:min-h-0 ${link}`}>Filing</a> : <span className="text-muted-foreground">Not linked</span>}
      </td>
    </tr>
  );
}

/** Regulation 29 filings, one row each. Cards on a phone. */
export default function ChangesTable({ rows, caption, showCompany = true }: { rows: readonly Change[]; caption: string; showCompany?: boolean }) {
  const ref = useStackTable();
  const heads = ["Holder", "Bought or sold, and how", "Stake before and after", "Dates", "Document"];
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{[...(showCompany ? ["Company"] : []), ...heads].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-left font-medium first:px-4">{h}</th>)}</tr>
        </thead>
        <tbody>{rows.map((c) => <Row key={c.application_no} c={c} showCompany={showCompany} />)}</tbody>
      </table>
    </Card>
  );
}
