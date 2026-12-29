import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import DataPageShell from "@/components/DataPageShell";
import CompanyConnections from "@/components/connections/CompanyConnections";
import CompanySearch from "@/components/connections/CompanySearch";
import ConnectionsStart from "@/components/connections/ConnectionsStart";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { trailOf } from "@/lib/connections";
import { loadNames } from "@/lib/connections-data";

const STALE_MS = 6 * 60 * 60_000;

const FAQ = [
  { q: "Where do these links come from?", a: "From documents companies send to the stock exchange: related-party filings, yearly reports, board filings and order notices. Bulk and block deals and index member lists come from NSE. Each line shows where it came from." },
  { q: "What is a related-party filing?", a: "A report a listed company sends every half year. It lists its dealings with companies and people connected to it, such as its parent or its subsidiaries, with the amounts." },
  { q: "Is this every link a company has?", a: "No. It shows only what our stored filings and lists say. Ordinary customers and suppliers are often never named anywhere, and only NSE companies can be chosen here." },
  { q: "Does a link mean one company affects the other's share price?", a: "No. A link is a fact from a filing. It is not a view on any share and not investment advice." },
];

/** /connections - the chosen company is in the address (?c=), and the steps that led there in ?via=. */
export default function ConnectionsPage() {
  const [params] = useSearchParams();
  const symbol = (params.get("c") ?? "").trim().toUpperCase();
  const names = useQuery({ queryKey: ["connection-names"], queryFn: loadNames, staleTime: STALE_MS });
  const known = symbol !== "" && names.data?.bySymbol.has(symbol);
  return (
    <DataPageShell
      path="/connections" crumb="Company connections" title="Company connections" faq={FAQ}
      seoTitle="Company Connections: Who a Listed Company Is Linked To"
      seoDescription="Pick an NSE company to see its group, the companies it deals with, order customers and suppliers, shared directors and more, each with the filing it comes from."
      description="Pick a company to see who our records link it to, and the filing that says so. Choose any linked company to walk on from there."
    >
      <CompanySearch names={names.data} />
      {names.isError ? (
        <Card className="mt-6 p-6 text-sm text-muted-foreground">The list of companies could not be loaded. Please try again in a few minutes.</Card>
      ) : symbol === "" ? <ConnectionsStart names={names.data} />
        : !names.data ? <Skeleton className="mt-8 h-[40rem] w-full" />
          : known ? <CompanyConnections symbol={symbol} trail={trailOf(params.get("via"), symbol)} names={names.data} />
            : <Card className="mt-6 p-6 text-sm text-muted-foreground">We have no NSE company with this symbol. Search for it by name above.</Card>}
    </DataPageShell>
  );
}
