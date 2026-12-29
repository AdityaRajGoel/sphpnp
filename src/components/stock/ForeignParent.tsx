import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { filedDay } from "@/lib/filing-facts";
import { foreignParentOf } from "@/lib/foreign-parents";

/** On a share page: the parent company listed abroad that this company's own filing names. */
export default function ForeignParent({ symbol }: { symbol: string }) {
  const pair = foreignParentOf(symbol);
  if (!pair) return null;
  return (
    <section aria-labelledby="foreign-parent">
      <Card className="px-4 py-3 text-sm">
        <h2 id="foreign-parent" className="font-semibold">Parent company listed abroad</h2>
        <p className="mt-1">
          {`Parent named in its related-party filing for the half-year to ${filedDay(pair.periodEnd)}:`} <span translate="no" className="font-medium">{pair.filedAs}</span>
        </p>
        <Link to={pair.href} className="link-arrow mt-1 inline-flex min-h-11 items-center font-medium text-secondary md:min-h-0">The parent's share price and results</Link>
        <p className="text-xs text-muted-foreground">
          Source: <a href={pair.filing} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-secondary">the filing at NSE</a>.
        </p>
      </Card>
    </section>
  );
}
