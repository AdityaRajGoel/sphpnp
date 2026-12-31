import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import AlsoIn from "@/components/connections/AlsoIn";
import ConnectionsDiagram from "@/components/connections/ConnectionsDiagram";
import ConnectionsList from "@/components/connections/ConnectionsList";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { linkStyle } from "@/components/daily/parts";
import { loadExtras } from "@/lib/connection-extras";
import { shortCompanyName } from "@/lib/company-links";
import { buildConnections, stepPath, type Names } from "@/lib/connections";
import { loadRecords } from "@/lib/connections-data";

const STALE_MS = 6 * 60 * 60_000;
const crumb = `inline-flex min-h-11 items-center ${linkStyle}`;

function Trail({ trail, name, names }: { trail: string[]; name: string; names: Names }) {
  if (trail.length === 0) return null;
  return (
    <nav aria-label="Companies you came through" className="mb-3 text-sm">
      <ol className="flex flex-wrap items-center gap-x-1.5 text-muted-foreground">
        {trail.map((s, i) => (
          <li key={s} className="flex items-center gap-1.5">
            <Link to={stepPath(s, trail.slice(0, i))} translate="no" className={crumb}>{shortCompanyName(names.bySymbol.get(s) ?? s)}</Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </li>
        ))}
        <li aria-current="page" translate="no" className="font-medium text-foreground">{name}</li>
      </ol>
    </nav>
  );
}

const note = (text: string) => <Card className="p-6 text-sm text-muted-foreground">{text}</Card>;

/** Everything linked to one company: the trail, the picture, the grouped list and the other places. */
export default function CompanyConnections({ symbol, trail, names }: { symbol: string; trail: string[]; names: Names }) {
  const full = names.bySymbol.get(symbol)!;
  const name = shortCompanyName(full);
  const records = useQuery({ queryKey: ["connections", symbol], queryFn: () => loadRecords(symbol), staleTime: STALE_MS, retry: 1 });
  const extras = useQuery({ queryKey: ["connection-extras", symbol], queryFn: () => loadExtras(symbol), staleTime: STALE_MS });
  const entries = useMemo(() => (records.data ? buildConnections({ self: { symbol, name: full }, names, ...records.data }) : []), [records.data, symbol, full, names]);
  const next = [...trail, symbol];
  return (
    <section aria-labelledby="chosen" className="mt-8">
      <Trail trail={trail} name={name} names={names} />
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h2 id="chosen" translate="no" className="text-xl font-semibold">{name}</h2>
        <Link to={`/stock/${encodeURIComponent(symbol)}`} className={`${crumb} text-sm text-secondary`}>Share page</Link>
      </div>
      <p className="mb-5 min-h-5 text-sm text-muted-foreground">{entries.length === 0 ? "" : (entries.length === 1 ? "1 linked company, fund or firm." : `${entries.length} linked companies, funds and firms.`)}</p>
      {records.isError ? note("The records could not be loaded. Please try again in a few minutes.") : !records.data ? <Skeleton className="h-[36rem] w-full" /> : (
        <>
          {records.data.partial && entries.length > 0 && <p role="status" className="mb-4 text-sm text-muted-foreground">Some records could not be loaded, so this list may be short.</p>}
          {entries.length === 0 && records.data.partial ? note("The records could not be loaded. Please try again in a few minutes.") : entries.length === 0 ? note("Our records do not link this company to another one. That does not mean it has no links. It means none appear in the filings and lists we hold.") : (
            <div className="space-y-8">
              <ConnectionsDiagram name={name} entries={entries} trail={next} />
              <ConnectionsList key={symbol} entries={entries} trail={next} />
            </div>
          )}
          {extras.data ? <AlsoIn lines={extras.data} /> : extras.isLoading && <Skeleton className="mt-8 h-48 w-full" />}
        </>
      )}
    </section>
  );
}
