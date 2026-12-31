import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import EconomyShell, { type FaqEntry } from "@/components/economy/EconomyShell";
import { Section } from "@/components/economy/parts";
import CropCompanies from "@/components/links/CropCompanies";
import FactsTable, { ReportNotice } from "@/components/world/FactsTable";
import { shortDate } from "@/lib/market-data";
import { getMandiPrices, type MandiLine } from "@/lib/market-reports";
import { plain, signed } from "@/lib/world-instruments";

const HOUR = 60 * 60_000;
const rupees = (v: number | null) => (v === null ? "—" : `₹${Math.round(v).toLocaleString("en-IN")}`);
const FAQ_ITEMS: FaqEntry[] = [
  { q: "What is a mandi?", a: "A regulated market yard where farmers sell their crop to traders, usually by auction. Thousands of them report the day's prices and arrivals to the agriculture ministry's Agmarknet." },
  { q: "What is the minimum support price?", a: "The price at which the government undertakes to buy a crop through its agencies. It is announced before each season. Mandi prices can be above it or below it, because most of the crop is sold to private traders." },
  { q: "Why did a price jump in a day?", a: "The figure is an average over every mandi that reported. On a day when fewer report, or when a cheaper or dearer state sells more, the average moves even if no single market did." },
  { q: "How do I compare it with what I pay?", a: "A quintal is 100 kilograms, so ₹2,500 a quintal is ₹25 a kilogram at the farm gate. Cleaning, transport, storage, tax and the shop's margin come on top." },
];

function Crops({ lines }: { lines: MandiLine[] }) {
  const newest = lines.map((l) => l.price_date).sort().at(-1);
  const groups = [...new Set(lines.map((l) => l.crop_group))].sort();
  return (
    <>
      {groups.map((group) => (
        <Section key={group} id={group.toLowerCase().replace(/[^a-z]+/g, "-")} title={group} subtitle="Average price over all mandis that reported, in rupees a quintal.">
          <FactsTable
            caption={`${group}: mandi prices`} head="Crop" columns={["Price", "On the day before", "Support price", "Against it", "Arrivals, tonnes"]}
            rows={lines.filter((l) => l.crop_group === group).sort((a, b) => a.crop.localeCompare(b.crop)).map((l) => ({
              key: l.crop,
              name: <>{l.crop}{l.price_date !== newest && <span className="block text-xs font-normal text-muted-foreground">{shortDate(l.price_date)}</span>}</>,
              cells: [rupees(l.price), signed(l.change), rupees(l.msp), signed(l.againstMsp), l.arrivals === null ? "—" : l.arrivals < 1 ? "Under 1" : Math.round(l.arrivals).toLocaleString("en-IN")],
            }))}
          />
        </Section>
      ))}
    </>
  );
}

/** /commodities/mandi-prices - what Indian farmers are paid for their crops, beside the support price. */
export default function MandiPricesPage() {
  const found = useQuery({ queryKey: ["mandi-prices"], queryFn: getMandiPrices, staleTime: HOUR });
  const lines = found.data ?? [];
  const newest = lines.map((l) => l.price_date).sort().at(-1);
  return (
    <EconomyShell
      eyebrow="Commodities"
      seoTitle="Mandi Prices Today: Wheat, Paddy, Tur, Onion and MSP"
      seoDescription="All-India average mandi prices of 24 crops today, from wheat, paddy and tur to onion and cotton, with the day's change, arrivals and the minimum support price."
      title="Mandi prices"
      description={newest ? `What farmers were paid on ${shortDate(newest)}, on average across India, beside the government's support price.` : "What farmers are paid, on average across India, beside the government's support price."}
      crumbs={[{ name: "Home", url: "/" }, { name: "Commodities", url: "/commodities" }, { name: "Mandi prices" }]}
      faq={FAQ_ITEMS}
      faqTitle="Mandi prices: common questions"
      dataset={{ name: "All-India average mandi prices", description: "Daily average wholesale prices and arrivals of 24 crops in India's regulated markets, with minimum support prices.", url: "https://www.sphpnp.com/commodities/mandi-prices", isBasedOn: ["https://agmarknet.gov.in"] }}
    >
      <div className="mt-6">{lines.length > 0 ? <Crops lines={lines} /> : <ReportNotice loading={found.isLoading} />}</div>
      <CropCompanies />
      <p className="mt-8 text-xs text-muted-foreground">
        Source: <a href="https://agmarknet.gov.in" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Agmarknet</a>, Directorate of Marketing and Inspection, Government of India. See also{" "}
        <Link to="/global-markets/commodities/farm-supply" className="underline underline-offset-2">world crops</Link> and <Link to="/commodities" className="underline underline-offset-2">MCX prices</Link>.
      </p>
    </EconomyShell>
  );
}
