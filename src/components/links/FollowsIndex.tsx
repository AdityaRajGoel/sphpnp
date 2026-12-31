import { Link } from "react-router-dom";
import { indexTitle, listSlug } from "@/lib/market-lists";

/** From a fund's page to the page of the index it follows, when there is one. */
export default function FollowsIndex({ indexName }: { indexName: string | null }) {
  if (!indexName) return null;
  return (
    <p className="mt-4 text-sm">
      <Link to={`/indices/${listSlug(indexName)}`} className="link-arrow inline-flex min-h-11 items-center font-medium text-secondary md:min-h-0">
        {`The ${indexTitle(indexName)} and the companies in it`}
      </Link>
    </p>
  );
}
