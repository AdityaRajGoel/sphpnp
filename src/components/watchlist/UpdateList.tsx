import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { filedDay } from "@/lib/filing-facts";
import type { Line, Part } from "@/lib/watchlist-updates";

const FIRST = 10;

type Props = { title: string; empty: string; source: string; part: Part | undefined; broken: boolean };

export default function UpdateList({ title, empty, source, part, broken }: Props) {
  const [all, setAll] = useState(false);
  const failed = broken || !!part?.failed;
  const lines = part?.lines ?? [];
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h3 className="text-base font-semibold">{title}</h3>
      {!part && !broken && <div className="mt-3 space-y-3" aria-busy="true">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>}
      {failed && <p role="alert" className="mt-2 text-sm text-muted-foreground">Some of this could not be loaded. Try again later.</p>}
      {part && lines.length === 0 && !failed && <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}
      {lines.length > 0 && (
        <ul className="mt-1 divide-y">
          {(all ? lines : lines.slice(0, FIRST)).map((line) => <Row key={line.id} line={line} />)}
        </ul>
      )}
      {lines.length > FIRST && (
        <Button variant="outline" size="sm" className="mt-2 min-h-11" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${lines.length}`}
        </Button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{source}</p>
    </Card>
  );
}

function Row({ line }: { line: Line }) {
  return (
    <li className="py-2.5 text-sm [overflow-wrap:anywhere]">
      <div className="flex items-baseline justify-between gap-3">
        <Link to={`/stock/${encodeURIComponent(line.symbol)}`} className="inline-flex min-h-11 min-w-0 items-center font-semibold hover:text-secondary">
          <span translate="no">{line.name}</span>
        </Link>
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{filedDay(line.date)}</span>
      </div>
      {line.holder && <p className="text-muted-foreground" translate={line.holder.named ? "no" : undefined}>{line.holder.label}</p>}
      <p>{line.text}</p>
      {line.more && <p className="line-clamp-2 text-muted-foreground">{line.more}</p>}
      {line.href && (
        <a href={line.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-secondary underline-offset-4 hover:underline">
          Read the filing
        </a>
      )}
    </li>
  );
}
