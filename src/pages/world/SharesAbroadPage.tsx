import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { MonthTable, PriceTable } from "@/components/world/AbroadTables";
import WorldPage from "@/components/world/WorldPage";
import { dayName, loadAbroadReport } from "@/lib/shares-abroad";

const HOUR = 60 * 60_000;

const FAQ = [
  { q: "What is an ADS?", a: "An American depositary share. A US bank holds a company's Indian shares and issues a share that trades in dollars in New York. Each one stands for a fixed number of Indian shares." },
  { q: "Why are the two prices not the same?", a: "Indian rules limit how many ordinary shares can be turned into new ADSs, so traders cannot always buy in one place and sell in the other. The two markets are also open at different hours, and the rupee moves against the dollar." },
  { q: "Which price is the correct one?", a: "Neither is called correct here. Each is the price buyers and sellers agreed in that market, at that time." },
  { q: "Why is the date different for the two prices?", a: "New York closes hours after Mumbai, and the two have different holidays. So we show the date beside each price." },
];

/** /global-markets/indian-shares-abroad - Indian shares that also trade in New York, both prices side by side. */
export default function SharesAbroadPage() {
  const query = useQuery({ queryKey: ["shares-abroad"], queryFn: loadAbroadReport, staleTime: HOUR });
  const rows = query.data?.rows ?? [];
  const months = query.data?.months ?? [];
  const latest = rows.map((r) => r.newYorkDate).sort().at(-1);
  return (
    <WorldPage
      title="Indian shares that trade in New York"
      seoTitle="Indian ADRs: New York Price Beside the NSE Price in Rupees"
      description="Infosys, Wipro, HDFC Bank, ICICI Bank and Dr. Reddy's trade in India and in New York. See both prices in rupees, the difference in percent and the value traded."
      crumb="Indian shares abroad"
      state={query.isLoading ? "loading" : rows.length > 0 ? "ready" : "failed"}
      updatedAt={latest}
      faq={FAQ}
      source="New York prices from Yahoo Finance, NSE closes from the exchange's daily price file, and shares per ADS from each company's Form 20-F at the US regulator (SEC)."
    >
      <p className="mt-6 max-w-prose leading-relaxed">Some Indian companies also list in New York. There, a US bank holds the Indian shares and issues an American depositary share (ADS) that trades in dollars. Below, the dollar price is turned into rupees and divided by the Indian shares in one ADS, so both prices are for one share.</p>
      <section aria-labelledby="prices" className="mt-8">
        <SectionHeader compact id="prices" title="The two prices side by side" description="A plus sign means the New York price is higher than the NSE close." />
        <div className="mt-4 min-h-[116rem] md:min-h-[26rem]">
          {query.isLoading ? <Skeleton className="h-[116rem] w-full md:h-[26rem]" /> : rows.length > 0 ? <PriceTable rows={rows} /> : (
            <Card className="p-6 text-sm text-muted-foreground">{query.isError ? "The prices could not be loaded. Please try again in a few minutes." : "No pair of prices can be compared just now."}</Card>
          )}
        </div>
        {rows.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{`Latest New York date: ${dayName(latest!)}. The NSE close is the one of the same day, or the last one before it. The rupee rate is the one we held when the New York price was read. The average day's trade covers about three months: the number of shares in New York is turned into money at the latest price, and NSE's is the average of its daily value.`}</p>}
      </section>
      {months.length > 0 && (
        <section aria-labelledby="by-month" className="mt-12">
          <SectionHeader compact id="by-month" title="The difference month by month" description="At the last close of each finished month. A plus sign means New York was higher." />
          <div className="mt-4"><MonthTable months={months} /></div>
          <p className="mt-2 text-xs text-muted-foreground">Worked out from our stored monthly New York prices in rupees and NSE's closes, which we hold from September 2025. The last trading day of a month can differ between the two markets.</p>
        </section>
      )}
    </WorldPage>
  );
}
