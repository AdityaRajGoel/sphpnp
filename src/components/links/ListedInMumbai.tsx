import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { abroadByUs, type ShareAbroad } from "@/data/shares-abroad";
import { dayName, gapText, loadComparison, rupees } from "@/lib/shares-abroad";

const HOUR = 60 * 60_000;

function Block({ share }: { share: ShareAbroad }) {
  const { data, isLoading } = useQuery({ queryKey: ["share-abroad", share.us], queryFn: () => loadComparison(share), staleTime: HOUR });
  return (
    <section aria-labelledby="listed-in-mumbai" className="mt-12 scroll-mt-28">
      <SectionHeader compact id="listed-in-mumbai" title="The same company in Mumbai" className="mb-3" />
      <Card className="min-h-52 p-4 text-sm sm:min-h-32">
        {isLoading ? <Skeleton className="h-24 w-full" /> : (
          <>
            {data ? <p>{`NSE close on ${dayName(data.nseDate)}: ${rupees(data.nseClose)}. The New York price of ${dayName(data.newYorkDate)} for one Indian share is ${rupees(data.rupeesPerShare)}, a gap of ${gapText(data.gapPct)}. Indian shares in one US share: ${share.sharesPerAds}.`}</p>
              : <p className="text-muted-foreground">The two prices cannot be compared just now.</p>}
            <div className="mt-1 flex flex-wrap gap-x-6">
              <Link to={`/stock/${share.nse}`} className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-secondary"><span><span translate="no">{share.name}</span>{" "}<span>on NSE</span></span></Link>
              <Link to="/global-markets/indian-shares-abroad" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-secondary">All Indian shares that trade in New York</Link>
            </div>
          </>
        )}
      </Card>
    </section>
  );
}

/** On a foreign company page: the way back to the NSE share, for the Indian companies listed in New York. */
export default function ListedInMumbai({ symbol }: { symbol: string }) {
  const share = abroadByUs(symbol);
  return share ? <Block share={share} /> : null;
}
