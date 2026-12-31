import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { outlookText, type Line } from "@/lib/credit-rating-changes";
import { filedDay } from "@/lib/filing-facts";
import { webHref } from "@/lib/stock-disclosures";

const cell = "px-3 py-3 text-left align-top";
const link = "underline decoration-border underline-offset-4 hover:text-secondary";
const tap = "inline-flex min-h-11 items-center md:min-h-0";

// The filed action words; anything new from the exchange is shown as it comes.
const ACTION: Record<string, string> = { reaffirmed: "Reaffirmed", assigned: "Assigned", revised: "Revised", withdrawn: "Withdrawn", other: "Other change" };
const MOVE = { raised: "Raised to a higher grade", lowered: "Lowered to a lower grade" };

function Company({ line }: { line: Line }) {
  return (
    <th scope="row" className={`${cell} px-4 font-medium`}>
      {line.link
        ? <Link to={`/stock/${encodeURIComponent(line.link)}`} translate="no" className={`${tap} ${link}`}>{line.company}</Link>
        : <span translate="no">{line.company}</span>}
    </th>
  );
}

function Grade({ line }: { line: Line }) {
  const outlook = outlookText(line);
  return (
    <td className={`stack-wide ${cell}`}>
      <p className="font-semibold [overflow-wrap:anywhere]" translate="no">{line.action === "revised" && line.prev_rating ? `${line.prev_rating} → ${line.rating}` : line.rating}</p>
      {outlook && <p className="text-xs text-muted-foreground">{`${outlook} outlook`}</p>}
    </td>
  );
}

function Securities({ line }: { line: Line }) {
  return (
    <td className={`${cell} tabular-nums`}>
      {line.securities > 0 && <p>{line.securities}</p>}
      {line.securities === 0 && <p className="text-muted-foreground">No ISIN yet</p>}
      {line.securities > 0 && line.unnumbered && <p className="text-xs text-muted-foreground">Some with no ISIN yet</p>}
    </td>
  );
}

function Row({ line }: { line: Line }) {
  const href = webHref(line.xbrl_url);
  return (
    <tr className="border-t">
      <Company line={line} />
      <Grade line={line} />
      <td className={cell}>
        <p>{ACTION[line.action] ?? line.action}</p>
        {line.move && <p className="text-xs text-muted-foreground">{MOVE[line.move]}</p>}
      </td>
      <td className={cell}>{line.agency ? <span translate="no">{line.agency}</span> : <span className="text-muted-foreground">Not stated</span>}</td>
      <td className={`${cell} tabular-nums`}>{filedDay(line.rating_date)}</td>
      <Securities line={line} />
      <td className={cell}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={`Filing by ${line.company}`} className={`${tap} ${link}`}>Filing</a> : <span className="text-muted-foreground">Not linked</span>}
      </td>
    </tr>
  );
}

const HEADS = ["Company", "Rating", "What the agency did", "Agency", "Rating date", "Securities", "Document"];

/** Rating actions, one line each. Cards on a phone. */
export default function RatingsTable({ lines, caption }: { lines: readonly Line[]; caption: string }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-left font-medium first:px-4">{h}</th>)}</tr>
        </thead>
        <tbody>{lines.map((l) => <Row key={l.key} line={l} />)}</tbody>
      </table>
    </Card>
  );
}
