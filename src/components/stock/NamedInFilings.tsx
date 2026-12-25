import { useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import CompanyLink from "@/components/stock/CompanyLink";
import { dealtAmount, linkHref, shortCompanyName } from "@/lib/company-links";
import { filedMonth } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { shortRupees, webHref } from "@/lib/stock-disclosures";
import type { RelatedPartyLink } from "../../../supabase/functions/_shared/filing-links";

const ROWS_SHOWN = 8;
/** Kinds of deal listed for one company; the rest is in its filing. */
const DEALS_SHOWN = 3;

/** The other side of the company's dealings: listed companies that name it as a related party in their own filings. */
export default function NamedInFilings({ links, name }: { links: RelatedPartyLink[]; name: string }) {
  const [all, setAll] = useState(false);
  if (links.length === 0) return null;
  const shown = all ? links : links.slice(0, ROWS_SHOWN);
  const periods = [...new Set(links.map((l) => l.period_end))].sort();
  return (
    <motion.section {...revealSection} aria-labelledby="named-heading">
      <SectionHeader compact id="named-heading" title="Dealings with listed companies" className="mb-4"
        description={`Listed companies that report business with ${name} as a related party, half year to ${filedMonth(periods[periods.length - 1])}.`} />
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full text-sm sm:min-w-[560px]">
          <caption className="sr-only">Listed companies whose filings name {name}, largest dealings first</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Reported by</th>
              <th scope="col" className="p-3 font-medium">Its deals with {name}</th>
              <th scope="col" className="hidden p-3 text-right font-medium sm:table-cell">Total</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const href = webHref(l.source_url);
              return (
                <tr key={l.filer} className="border-b align-top last:border-0 hover:bg-muted/30">
                  <th scope="row" className="p-3 text-left font-medium">
                    <CompanyLink href={linkHref("stock", l.filer)}>{shortCompanyName(l.filer_name)}</CompanyLink>
                    <span className="block text-xs font-normal text-muted-foreground">
                      {[l.relationship, l.by_subsidiary && "deals made by its subsidiaries"].filter(Boolean).join(" · ")}
                      {href && <>{(l.relationship || l.by_subsidiary) && " · "}<a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-foreground">filing</a></>}
                    </span>
                  </th>
                  <td className="p-3">
                    <ul className="space-y-0.5">
                      {l.deals.slice(0, DEALS_SHOWN).map((d) => (
                        <li key={d.type}>{d.type}<span className={`whitespace-nowrap tabular-nums text-muted-foreground ${l.deals.length > 1 ? "" : "sm:hidden"}`}> {shortRupees(d.amount)}</span></li>
                      ))}
                    </ul>
                  </td>
                  <td className="hidden whitespace-nowrap p-3 text-right tabular-nums sm:table-cell">{shortRupees(dealtAmount(l))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      {links.length > ROWS_SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${links.length}`}
        </button>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        From those companies' own reports to NSE. A sale or purchase is described from the side of the company that reported it.
      </p>
    </motion.section>
  );
}
