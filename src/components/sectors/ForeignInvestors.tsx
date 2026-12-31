import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { flowText, type ForeignFlows } from "@/lib/sector-page";
import { shortRupees } from "@/lib/stock-disclosures";
import { fullDate } from "./format";

const held = (cr: number | null) => (cr === null ? "Not given" : shortRupees(cr * 1e7));

export default function ForeignInvestors({ flows }: { flows: ForeignFlows }) {
  const several = flows.lines.length > 1;
  const lines = several ? [...flows.lines, { sector: "Together", net: flows.net, held: flows.held }] : flows.lines;
  return (
    <section aria-labelledby="foreign-investors" className="mt-8">
      <SectionHeader compact id="foreign-investors" title="Foreign investors" description={`Shares bought or sold by foreign portfolio investors in the fortnight to ${fullDate(flows.fortnightEnd)}, and what they held at its end.`} />
      <Card className="mt-3 overflow-x-auto p-0">
        <table aria-labelledby="foreign-investors" className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th scope="col" className="p-3 text-left font-medium">NSDL sector</th>
              <th scope="col" className="p-3 text-right font-medium">In the fortnight</th>
              <th scope="col" className="p-3 text-right font-medium">Shares held</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.sector} className="border-b last:border-0">
                <th scope="row" className="p-3 text-left font-normal">{l.sector}</th>
                <td className="p-3 text-right tabular-nums">{flowText(l.net)}</td>
                <td className="p-3 text-right tabular-nums">{held(l.held)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">
        Source: NSDL, fortnight ended {fullDate(flows.fortnightEnd)}. NSDL groups companies its own way, so these are not exactly the stocks below.{" "}
        <Link to="/market-pulse#flows" className="underline underline-offset-2">All sectors and daily flows</Link>
      </p>
    </section>
  );
}
