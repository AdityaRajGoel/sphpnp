import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { linkHref } from "@/lib/company-links";
import { filedDay } from "@/lib/filing-facts";
import { listedInIndia } from "@/lib/foreign-parents";

/** On a foreign company's page: the Indian listed companies whose own filings name it as parent. */
export default function ListedInIndia({ symbol }: { symbol: string }) {
  const pairs = listedInIndia(symbol);
  if (pairs.length === 0) return null;
  return (
    <section aria-labelledby="listed-in-india" className="mt-12 scroll-mt-28">
      <SectionHeader compact id="listed-in-india" title="Listed in India" className="mb-3" />
      <Card className="p-0">
        <ul>
          {pairs.map((p) => (
            <li key={p.symbol} className="border-b border-border px-4 py-3 text-sm last:border-0">
              <Link to={linkHref("stock", p.symbol)} translate="no" className="inline-flex min-h-11 items-center font-semibold underline-offset-2 hover:text-secondary hover:underline md:min-h-0">
                {p.name}<span className="ml-2 font-normal text-muted-foreground">{p.symbol}</span>
              </Link>
              <p className="text-muted-foreground">
                {`Parent named in its related-party filing for the half-year to ${filedDay(p.periodEnd)}:`} <span translate="no">{p.filedAs}</span>.{" "}
                <a href={p.filing} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-secondary">The filing at NSE</a>
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
