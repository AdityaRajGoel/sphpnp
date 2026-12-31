import type { BondKind } from "../../../supabase/functions/_shared/nse-bonds";

const YIELD_NOTE = "Yield is our own calculation from the last traded price, interest included, held to maturity and compounded twice a year. It is left out for trades under ₹10,000 of face value and in a bond's last 30 days.";
const NOTES: Record<BondKind, string> = {
  government: YIELD_NOTE,
  state: YIELD_NOTE,
  treasury_bill: "Yield is our own calculation: the gain from the last traded price to ₹100, scaled to a year. It is left out for trades under ₹10,000 of face value and in a bill's last 30 days.",
  company: "NSE does not publish interest dates for company bonds, so no yield is worked out here. The price includes the interest built up so far. A rating under a bond's name is the latest each agency filed with NSE for it, on the date shown; Not on record means we hold no such filing, not that the bond is unrated. Check the current rating with the agency.",
};

export default function BondNotes({ kind }: { kind: BondKind }) {
  return (
    <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
      {NOTES[kind]} Prices are from trades on NSE, recorded once each trading evening. A bond that has not traded since we began keeping them has no price yet. For information only, not investment advice.
    </p>
  );
}
