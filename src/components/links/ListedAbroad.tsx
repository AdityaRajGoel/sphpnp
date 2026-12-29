import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { abroadByNse, type ShareAbroad } from "@/data/shares-abroad";
import { dayName, dollars, gapText, loadComparison, rupees } from "@/lib/shares-abroad";

const HOUR = 60 * 60_000;

function Block({ share }: { share: ShareAbroad }) {
  const { data, isLoading } = useQuery({ queryKey: ["share-abroad", share.us], queryFn: () => loadComparison(share), staleTime: HOUR });
  return (
    <section aria-labelledby="listed-abroad" className="mt-8 scroll-mt-28">
      <SectionHeader compact id="listed-abroad" title="Also trades in New York" className="mb-3" />
      {/* The height is held while it loads, so nothing below jumps. */}
      <Card className="min-h-64 p-4 text-sm sm:min-h-[9.25rem]">
        {isLoading ? <Skeleton className="h-28 w-full" /> : (
          <>
            {data ? (
              <>
                <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div><dt className="text-xs text-muted-foreground">{`New York, ${dayName(data.newYorkDate)}`}</dt><dd className="font-semibold tabular-nums">{dollars(data.dollars)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">In rupees, per share here</dt><dd className="font-semibold tabular-nums">{rupees(data.rupeesPerShare)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">{`Gap to NSE close of ${dayName(data.nseDate)}`}</dt><dd className="font-semibold tabular-nums">{gapText(data.gapPct)}</dd></div>
                </dl>
                <p className="mt-2 text-xs text-muted-foreground">{`Indian shares in one US share: ${share.sharesPerAds}. New York closes after Mumbai.`}</p>
              </>
            ) : <p className="text-muted-foreground">The two prices cannot be compared just now.</p>}
            <Link to="/global-markets/indian-shares-abroad" className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-secondary">All Indian shares that trade in New York</Link>
          </>
        )}
      </Card>
    </section>
  );
}

/** On an Indian stock page: the same company's price in New York. Nothing for companies with no US listing. */
export default function ListedAbroad({ symbol }: { symbol: string }) {
  const share = abroadByNse(symbol);
  return share ? <Block share={share} /> : null;
}
