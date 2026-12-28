import { lazy, Suspense, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import { getReport } from "@/lib/market-reports";
import NetworkFigures from "@/components/world/supply/Bitcoin";
import { CropBalance, CropCountries } from "@/components/world/supply/Crops";
import { OilProducers } from "@/components/world/supply/Oil";

const DAY = 24 * 60 * 60_000;
const SHOWN = 6;
const COMMODITIES = "/global-markets/commodities";
/** Which report an instrument's page draws on. Metals come from a file of the site's own, loaded only on their pages. */
const OIL = new Set(["BZ=F", "CL=F"]);
const CROPS = new Set(["ZW=F", "ZC=F", "ZS=F", "CT=F"]);
const METALS = new Set(["GC=F", "SI=F", "PL=F", "PA=F", "HG=F", "ALI=F"]);
const MetalSection = lazy(() => import("@/components/world/supply/MetalSection"));

export function SupplySection({ title, subtitle, link, children }: { title: string; subtitle: string; link: { to: string; label: string }; children: ReactNode }) {
  return (
    <section aria-labelledby="supply" className="mt-12 scroll-mt-28">
      <SectionHeading id="supply" title={title} subtitle={subtitle}>
        <Link to={link.to} className="inline-flex min-h-11 items-center text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">{link.label}</Link>
      </SectionHeading>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function OilSection() {
  const { data } = useQuery({ queryKey: ["market-report", "oil-supply"], queryFn: () => getReport("oil-supply"), staleTime: DAY });
  if (!data) return null;
  return <SupplySection title="Who pumps it" subtitle="The largest producers and India." link={{ to: `${COMMODITIES}/oil-supply`, label: "Oil supply and use" }}><div className="max-w-3xl"><OilProducers oil={data} limit={SHOWN} /></div></SupplySection>;
}

function CropSection({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["market-report", "farm-supply"], queryFn: () => getReport("farm-supply"), staleTime: DAY });
  const crop = data?.crops.find((c) => c.symbol === symbol);
  if (!crop) return null;
  return (
    <SupplySection title="Who grows it" subtitle="The world's crop season by season, and the largest growers. Projections are the US agriculture department's." link={{ to: `${COMMODITIES}/farm-supply`, label: "All world crops" }}>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.3fr] [&>*]:min-w-0"><div><CropBalance crop={crop} /></div><div><CropCountries crop={crop} limit={SHOWN} /></div></div>
    </SupplySection>
  );
}

function BitcoinSection() {
  const { data } = useQuery({ queryKey: ["market-report", "bitcoin-network"], queryFn: () => getReport("bitcoin-network"), staleTime: DAY });
  if (!data) return null;
  return <SupplySection title="The network" subtitle="How many coins there are, and what it takes to make new ones." link={{ to: "/global-markets/crypto/bitcoin-network", label: "More on the network" }}><NetworkFigures network={data} /></SupplySection>;
}

/** Where a commodity comes from, or how a coin is made. Nothing for instruments without a report. */
export default function WhereFrom({ symbol }: { symbol: string }) {
  if (OIL.has(symbol)) return <OilSection />;
  if (CROPS.has(symbol)) return <CropSection symbol={symbol} />;
  if (METALS.has(symbol)) return <Suspense fallback={null}><MetalSection symbol={symbol} /></Suspense>;
  return symbol === "BTC-USD" ? <BitcoinSection /> : null;
}
