import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { HeaderStat } from "@/components/PageHeader";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import WorldPage, { stateOf } from "@/components/world/WorldPage";
import { CropBalance, CropCountries, seasonName } from "@/components/world/supply/Crops";
import IndiaCrops from "@/components/world/supply/IndiaCrops";
import { shortDate } from "@/lib/market-data";
import { instrumentPath, marketBySlug } from "@/lib/market-pages";
import { changeIn, getReport, type FarmCrop } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const COUNTRIES_SHOWN = 8;

/** Every crop on one line: how big it is and how that compares with the season before. */
function Overview({ crops }: { crops: FarmCrop[] }) {
  return (
    <FactsTable
      caption="World crops this season" head="Crop" columns={["Grown", "On last season", "Used", "Left over", "Left over, % of use"]}
      rows={crops.map((c) => {
        const at = c.seasons.length - 1;
        const { production, use, stocks } = c.world;
        const [grown, before, used, left] = [production[at], production[at - 1], use[at], stocks[at]];
        const cover = left !== null && used ? (left / used) * 100 : null;
        return {
          key: c.slug,
          name: <><a href={`#${c.slug}`} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{c.name}</a><span className="block text-xs font-normal text-muted-foreground">{c.unit}</span></>,
          cells: [plain(grown), grown === null ? "—" : signed(changeIn(grown, before)), plain(used), plain(left), plain(cover, "%")],
        };
      })}
    />
  );
}

/** /global-markets/commodities/farm-supply - how much of each big crop the world grows, uses, trades and has left. */
export default function FarmSupplyPage() {
  const report = useQuery({ queryKey: ["market-report", "farm-supply"], queryFn: () => getReport("farm-supply"), staleTime: DAY });
  const farm = report.data;
  return (
    <WorldPage
      title="World crops: grown, used and left over"
      seoTitle="World Wheat, Rice, Corn and Soybean Production by Country"
      description="How much wheat, rice, corn, soybean, soybean oil and cotton the world grows, uses and has left each season, country by country, with India's share."
      market={marketBySlug("commodities")}
      crumb="World crops"
      state={stateOf(report)}
      updatedAt={farm?.released}
      stats={farm && <HeaderStat label="Report of" value={shortDate(farm.released)} />}
      source="Figures from the World Agricultural Supply and Demand Estimates of the US Department of Agriculture, which come out once a month. Where further crops are shown, they are from the USDA Foreign Agricultural Service, PSD."
      faq={[
        { q: "What do estimate and projection mean?", a: "They are the US department's own words. An estimate is for a season whose harvest is mostly in. A projection is what the department expects of a season still under way, and it changes the figure every month as fields are surveyed. Neither is our view." },
        { q: "Why does what is left over matter?", a: "It is the cushion for a bad harvest. Traders compare it with a year's use: a low share means a poor crop would be felt sooner." },
        { q: "When does a season start?", a: "It follows the harvest and differs by crop and country. 2026/27 for wheat in India is the crop cut in the spring of 2026." },
        { q: "Is India's figure the government's?", a: "No. It is the US department's estimate, which can differ from the Indian agriculture ministry's." },
      ]}
    >
      {farm ? (
        <>
          <Overview crops={farm.crops} />
          {farm.crops.map((crop) => {
            const page = crop.symbol && instrumentPath(crop.symbol);
            return (
              <section key={crop.slug} aria-labelledby={crop.slug} className="mt-12 scroll-mt-28">
                <SectionHeading id={crop.slug} title={crop.name} subtitle={`Newest season: ${seasonName(crop, crop.seasons.length - 1)}.`}>
                  {page && <Link to={page} className="inline-flex min-h-11 items-center text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">{`${crop.name} price`}</Link>}
                </SectionHeading>
                <div className="mt-4 grid gap-5 xl:grid-cols-[1fr_1.3fr] [&>*]:min-w-0">
                  <div><CropBalance crop={crop} /></div>
                  <div><CropCountries crop={crop} limit={COUNTRIES_SHOWN} /></div>
                </div>
              </section>
            );
          })}
        </>
      ) : <ReportNotice loading={report.isLoading} />}
      <IndiaCrops />
      <p className="mt-8 text-sm text-muted-foreground">
        What Indian farmers are paid: <Link to="/commodities/mandi-prices" className="underline underline-offset-4 hover:text-secondary">mandi prices</Link>.
      </p>
    </WorldPage>
  );
}
