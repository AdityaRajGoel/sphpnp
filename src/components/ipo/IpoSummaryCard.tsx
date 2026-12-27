import { ScrollText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { Ipo } from "@/lib/ipo";
import { issueSummary } from "@/lib/ipo-company";

/** The issue in a few plain sentences, before the tables. */
export default function IpoSummaryCard({ ipo, today }: { ipo: Ipo; today: string }) {
  const sentences = issueSummary(ipo, today);
  if (sentences.length < 2) return null;
  return (
    <Card className="min-w-0"><CardContent className="p-4 md:p-6">
      <div className="flex items-start gap-2">
        <ScrollText className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <h2 className="text-h3">About the IPO</h2>
      </div>
      {/* One element per sentence: the Hindi version translates each on its own. */}
      <p className="mt-3 text-[0.9375rem] leading-relaxed">
        {sentences.map((s, i) => <span key={s}>{i > 0 && " "}{s}</span>)}
      </p>
    </CardContent></Card>
  );
}
