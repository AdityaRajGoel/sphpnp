import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { KIND_LABEL, closed, groupDay, type Entry, type Group } from "@/lib/market-calendar";
import { dayId, longDay } from "./format";

const SHOWN = 8;
const linkStyle = "underline underline-offset-4 hover:text-secondary";

function Row({ e }: { e: Entry }) {
  return (
    <li className="flex flex-col border-b py-2 last:border-0">
      {e.href
        ? <Link to={e.href} translate="no" className="inline-flex min-h-11 items-center font-medium underline-offset-4 hover:text-secondary hover:underline md:min-h-0">{e.name}</Link>
        : <span translate="no" className="font-medium">{e.name}</span>}
      <span className="break-words text-muted-foreground">{e.text}</span>
      {e.estimated && <span className="text-xs font-medium">Expected date, it can change</span>}
    </li>
  );
}

function KindCard({ group }: { group: Group }) {
  const [all, setAll] = useState(false);
  const { kind, entries } = group;
  return (
    <Card className="p-4">
      <h3 className="text-sm font-semibold">{KIND_LABEL[kind]}{entries.length > 1 && <span className="ml-2 font-normal tabular-nums text-muted-foreground">{entries.length}</span>}</h3>
      <ul className="mt-1 text-sm">{(all ? entries : entries.slice(0, SHOWN)).map((e) => <Row key={e.id} e={e} />)}</ul>
      {entries.length > SHOWN && (
        <Button variant="outline" size="sm" className="mt-2 h-11" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${entries.length}`}
        </Button>
      )}
    </Card>
  );
}

export default function DaySection({ date, today, entries }: { date: string; today: boolean; entries: Entry[] }) {
  return (
    <section id={dayId(date)} aria-labelledby={`${dayId(date)}-title`} className="mt-10 scroll-mt-28">
      <h2 id={`${dayId(date)}-title`} className="text-h3">{longDay(date)}</h2>
      {(today || closed(date)) && (
        <p className="mt-1 flex gap-3 text-sm text-muted-foreground">
          {today && <span>Today</span>}
          {closed(date) && <span>Market closed</span>}
        </p>
      )}
      <div className="mt-3 grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
        {groupDay(entries).map((g) => <KindCard key={g.kind} group={g} />)}
      </div>
    </section>
  );
}

export function SeeAlso() {
  return (
    <p className="mt-8 text-sm text-muted-foreground">
      <span>More detail: </span>
      <Link to="/results-calendar" className={linkStyle}>results calendar</Link>{", "}
      <Link to="/ipo" className={linkStyle}>IPOs</Link>{", "}
      <Link to="/economy/calendar" className={linkStyle}>economy calendar</Link>{", "}
      <Link to="/holidays" className={linkStyle}>market holidays</Link>{", "}
      <Link to="/global-markets/results" className={linkStyle}>foreign results</Link>
    </p>
  );
}
