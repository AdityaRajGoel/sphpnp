import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import { countryFigures, latestFigure, type CountryFigure, type Market } from "@/lib/market-pages";

const usdLarge = (v: number) => (v >= 1e12 ? `$${(v / 1e12).toFixed(2)} trillion` : `$${(v / 1e9).toFixed(0)} billion`);
const percent = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;
const people = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(2)} billion` : `${(v / 1e6).toFixed(1)} million`);
const FIGURES: { code: string; label: string; format: (v: number) => string }[] = [
  { code: "NY.GDP.MKTP.CD", label: "Size of the economy (GDP)", format: usdLarge },
  { code: "NY.GDP.MKTP.KD.ZG", label: "GDP growth", format: percent },
  { code: "NY.GDP.PCAP.CD", label: "GDP per person", format: (v) => `$${Math.round(v).toLocaleString("en-US")}` },
  { code: "FP.CPI.TOTL.ZG", label: "Inflation", format: percent },
  { code: "SL.UEM.TOTL.ZS", label: "Unemployment", format: percent },
  { code: "SP.POP.TOTL", label: "Population", format: people },
  { code: "NE.EXP.GNFS.ZS", label: "Exports, as a share of GDP", format: percent },
  { code: "BN.CAB.XOKA.GD.ZS", label: "Current account, as a share of GDP", format: percent },
];

const cell = (figure: CountryFigure | null, format: (v: number) => string) =>
  figure ? <>{format(figure.value)} <span className="text-xs font-normal text-muted-foreground max-sm:block">({figure.year})</span></> : "—";

/** The country's yearly figures beside India's. Renders nothing until the World Bank sync has them. */
export default function CountryEconomy({ market }: { market: Market }) {
  const { data } = useQuery({ queryKey: ["country-figures", market.worldBank], queryFn: () => countryFigures(market.worldBank!), enabled: !!market.worldBank, staleTime: 6 * 60 * 60_000 });
  const rows = FIGURES.map((f) => ({ ...f, own: latestFigure(data ?? [], market.worldBank ?? "", f.code), india: latestFigure(data ?? [], "IND", f.code) })).filter((r) => r.own);
  if (rows.length === 0) return null;
  const place = market.slug === "europe" ? "Euro area" : market.label;
  return (
    <section aria-labelledby="economy" className="mt-12 scroll-mt-28">
      <SectionHeading id="economy" title="The economy beside India's" subtitle="The latest full year each figure is available for." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">{place} and India, yearly figures</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr><th scope="col" className="px-3 py-2.5 text-left sm:px-4 font-medium">Figure</th><th scope="col" className="px-3 py-2.5 text-right font-medium">{place}</th><th scope="col" className="px-3 py-2.5 text-right sm:px-4 font-medium">India</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-t">
                <th scope="row" className="px-3 py-2 text-left sm:px-4 font-normal">{r.label}</th>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{cell(r.own, r.format)}</td>
                <td className="px-3 py-2 text-right sm:px-4 tabular-nums">{cell(r.india, r.format)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">World Bank Open Data, CC BY 4.0.</p>
    </section>
  );
}
