import RatingsTable from "@/components/credit-ratings/RatingsTable";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { daysBefore, WINDOW_DAYS, type Line } from "@/lib/credit-rating-changes";
import { filedDay } from "@/lib/filing-facts";

/** Ratings the agencies raised or lowered, dated in the last 30 days. */
export default function RecentMoves({ lines }: { lines: readonly Line[] }) {
  const since = daysBefore(WINDOW_DAYS, Date.now());
  const moved = lines.filter((l) => l.move && l.rating_date >= since);
  return (
    <section aria-labelledby="moves" className="mt-10">
      <SectionHeader compact id="moves" title="Raised or lowered in the last 30 days" description={`Ratings dated ${filedDay(since)} or later, filed with NSE. The same agency's earlier grade is shown first.`} />
      <div className="mt-4">
        {moved.length > 0
          ? <RatingsTable lines={moved} caption="Ratings raised or lowered in the last 30 days" />
          : <Card className="p-6 text-sm text-muted-foreground">No filing shows a rating raised or lowered in these 30 days.</Card>}
      </div>
    </section>
  );
}
