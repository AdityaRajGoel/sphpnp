import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { marketCapFormatter, signedPercent } from "@/lib/format-market";
import { priceSession } from "@/lib/price-session";
import type { Mover, SectorFigures as Figures } from "@/lib/sector-page";
import { fullDate, tone } from "./format";

function Movers({ title, list }: { title: string; list: Mover[] }) {
  if (list.length === 0) return null;
  return (
    <Card className="min-w-0 p-4">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul aria-label={title} className="mt-2 space-y-1.5 text-sm">
        {list.map((m) => (
          <li key={m.symbol} className="flex items-baseline justify-between gap-3">
            <Link to={`/stock/${encodeURIComponent(m.symbol)}`} className="min-w-0 truncate underline-offset-4 hover:underline">{m.name}</Link>
            <span className={`shrink-0 tabular-nums ${tone(m.changePct)}`}>{signedPercent(m.changePct)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function SectorFigures({ sector, figures: f }: { sector: string; figures: Figures }) {
  const session = f.stamp ? fullDate(priceSession(f.stamp)) : null;
  const stats: { label: string; value: string; note?: string; colour?: string }[] = [
    ...(f.changePct === null ? [] : [{ label: `Day's change, weighted by market value`, value: signedPercent(f.changePct), colour: tone(f.changePct), note: `Prices ${f.when}` }]),
    ...(f.rose + f.fell + f.unchanged > 0 ? [{ label: "Rose and fell", value: `${f.rose} rose, ${f.fell} fell`, note: f.unchanged ? `${f.unchanged} unchanged` : undefined }] : []),
    ...(f.cap === null ? [] : [{ label: "Combined market value", value: marketCapFormatter([f.cap])(f.cap) }]),
    ...(f.year ? [{ label: "Middle company's price change in a year", value: signedPercent(f.year.value, 1), colour: tone(f.year.value), note: `${f.year.count} companies` }] : []),
    ...(f.pe ? [{ label: "Middle company's P/E", value: f.pe.value.toFixed(1), note: `${f.pe.count} companies with a profit` }] : []),
    ...(f.growth ? [{ label: "Middle company's sales growth", value: signedPercent(f.growth.value, 1), note: `Latest quarter on a year earlier, ${f.growth.count} companies` }] : []),
  ];
  if (stats.length === 0) return null;
  return (
    <section aria-labelledby="sector-figures" className="mt-8">
      <SectionHeader compact id="sector-figures" title="The sector in figures" />
      <Card className="mt-3 p-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className={`text-lg font-semibold tabular-nums ${s.colour && s.colour !== "text-muted-foreground" ? s.colour : ""}`}>{s.value}</dd>
              {s.note && <dd className="text-xs text-muted-foreground">{s.note}</dd>}
            </div>
          ))}
        </dl>
      </Card>
      {(f.rises.length > 0 || f.falls.length > 0) && (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Movers title={`Biggest rises in ${sector} ${f.when}`} list={f.rises} />
          <Movers title={`Biggest falls in ${sector} ${f.when}`} list={f.falls} />
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Source: stock prices, company results and filings held on this site{session ? `, prices as of ${session}` : ""}. The middle company is the median: half are higher and half lower.
      </p>
    </section>
  );
}
