import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { filedDay, filedMonth } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { ResultReaction } from "@/lib/result-reactions";
import { signedPercent } from "@/lib/format-market";

const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (v: number) => signedPercent(v, 1);

/** What the price did over each quarter's results, stated as history. */
export default function ResultReactions({ reactions }: { reactions: ResultReaction[] }) {
  if (reactions.length === 0) return null;
  return (
    // The margin keeps the heading clear of the fixed header when a link (#reactions-heading) lands on it.
    <motion.section {...revealSection} aria-labelledby="reactions-heading" className="[&_h2]:scroll-mt-48">
      <SectionHeader compact id="reactions-heading" title="Price around results" className="mb-4"
        description="From the close before each quarter's results were filed to the close of the session after." />
      <Card tabIndex={0} className="overflow-x-auto p-0">
        <table className="data-table w-full text-sm">
          <caption className="sr-only">Closing price before and after each quarter's results</caption>
          <thead>
            <tr className="border-b text-left">
              <th scope="col" className="p-3 font-medium">Quarter</th>
              <th scope="col" className="hidden p-3 font-medium sm:table-cell">Results filed</th>
              <th scope="col" className="px-1 py-3 text-right font-medium sm:px-3"><span className="max-sm:sr-only">Close </span><span className="max-sm:capitalize">before</span></th>
              <th scope="col" className="px-1 py-3 text-right font-medium sm:px-3"><span className="max-sm:sr-only">Close </span><span className="max-sm:capitalize">after</span></th>
              <th scope="col" className="p-3 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody>
            {reactions.map((r) => (
              <tr key={r.period_end} className="border-b last:border-0 hover:bg-muted/30">
                <th scope="row" className="whitespace-nowrap p-3 text-left font-medium">{filedMonth(r.period_end)}<span className="block text-xs font-normal text-muted-foreground sm:hidden">filed {filedDay(r.filed_on)}</span></th>
                <td className="hidden whitespace-nowrap p-3 sm:table-cell">{filedDay(r.filed_on)}</td>
                <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums sm:px-3">{rupees(r.before.close)}</td>
                <td className="whitespace-nowrap px-1 py-3 text-right tabular-nums sm:px-3">{rupees(r.after.close)}</td>
                <td className={`whitespace-nowrap p-3 text-right font-semibold tabular-nums ${r.changePct > 0 ? "text-gain" : r.changePct < 0 ? "text-destructive" : ""}`}>{pct(r.changePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">Prices are adjusted for bonuses and splits. Other news and the wider market move prices on the same days, and past moves say nothing about the next results.</p>
    </motion.section>
  );
}
