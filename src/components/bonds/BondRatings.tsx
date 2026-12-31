import type { Rating } from "@/lib/bond-issuers";
import { shortCompanyName } from "@/lib/company-links";
import { shortDate } from "@/lib/market-data";

const QUIET = new Set(["new", "assigned", "reaffirmed", "revised"]);

/** Ratings as the agencies filed them, each with its date. No colour: a rating is not ours to judge. */
/** `labelled` says what is meant where no column heading does. */
export default function BondRatings({ ratings, labelled }: { ratings: readonly Rating[] | undefined; labelled?: boolean }) {
  if (!ratings?.length) return <span className="block">{labelled && <span>Rating: </span>}<span>Not on record</span></span>;
  return (
    <>
      {labelled && <span className="block">Rating:</span>}
      {ratings.map((r) => (
        <span key={r.agency ?? ""} className="block">
          {r.agency && <span translate="no">{shortCompanyName(r.agency)}: </span>}
          <span translate="no" className="font-medium text-foreground">{r.rating}</span>
          {!QUIET.has(r.action.toLowerCase()) && ` (${r.action})`}
          {r.rating_date && ` · ${shortDate(r.rating_date)}`}
        </span>
      ))}
    </>
  );
}
