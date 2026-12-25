import { useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import SectionHeader from "@/components/ui/section-header";
import CompanyLink from "@/components/stock/CompanyLink";
import FilingSource from "@/components/stock/FilingSource";
import type { PageFinder } from "@/lib/company-links";
import { filedMonth, type Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { companyName, partyName } from "@/lib/names";
import { shortRupees } from "@/lib/stock-disclosures";
import type { RelatedParties } from "../../../supabase/functions/_shared/filing-related-parties";

const DEALS_SHOWN = 8;
const NO_PAGE: PageFinder = () => null;

/** Money that moved between the company and its promoters, directors and group companies in the half year. */
export default function RelatedPartyDeals({ filing, findPage = NO_PAGE }: { filing: Filed<RelatedParties> | null; findPage?: PageFinder }) {
  const [all, setAll] = useState(false);
  if (!filing) return null;
  const { transactions, by_type: byType, count } = filing.data;
  const shown = all ? transactions : transactions.slice(0, DEALS_SHOWN);
  const hasBalance = transactions.some((t) => t.balance);

  return (
    <motion.section {...revealSection} aria-labelledby="related-heading">
      <SectionHeader compact id="related-heading" title="Related-party deals" className="mb-4"
        description={<>Business with promoters, directors and group companies in the half year to {filedMonth(filing.period_end)}.</>} />
      {byType.length > 0 && (
        <Card className="mb-3 p-4 sm:p-5">
          <h3 className="text-xs text-muted-foreground">The company's own deals, by kind</h3>
          <TileGrid as="dl" plain tablet={4} className="mt-3">
            {byType.slice(0, 4).map((t) => (
              <div key={t.type} className="flex min-w-0 flex-col-reverse justify-end">
                <dt className="text-xs text-muted-foreground">{t.type}</dt>
                <dd className="text-lg font-semibold tabular-nums">{shortRupees(t.amount)}</dd>
              </div>
            ))}
          </TileGrid>
        </Card>
      )}
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full min-w-[600px] text-sm">
          <caption className="sr-only">Largest related-party transactions, half year to {filedMonth(filing.period_end)}</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Party</th>
              <th scope="col" className="p-3 font-medium">Kind of deal</th>
              <th scope="col" className="p-3 text-right font-medium">Amount</th>
              {hasBalance && <th scope="col" className="p-3 text-right font-medium">Outstanding</th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={`${t.entity}|${t.party}|${t.type}`} className="border-b align-top last:border-0 hover:bg-muted/30">
                <th scope="row" className="p-3 text-left font-medium">
                  <CompanyLink href={findPage(t.party)}>{partyName(t.party)}</CompanyLink>
                  {(t.relationship || t.entity) && <span className="block text-xs font-normal text-muted-foreground">{[t.relationship, t.entity && `deal made by ${companyName(t.entity)}`].filter(Boolean).join(" · ")}</span>}
                </th>
                <td className="p-3">{t.type}</td>
                <td className="whitespace-nowrap p-3 text-right tabular-nums">{shortRupees(t.amount)}</td>
                {hasBalance && <td className="whitespace-nowrap p-3 text-right tabular-nums">{t.balance ? shortRupees(t.balance) : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {transactions.length > DEALS_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show ${transactions.length === count ? "all" : "the largest"} ${transactions.length}`}
        </button>
      )}
      <FilingSource filing={filing}>Pay to directors counts as a related-party deal. Names of directors' relatives are left out here.</FilingSource>
    </motion.section>
  );
}
