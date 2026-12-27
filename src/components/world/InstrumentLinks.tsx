import { Link } from "react-router-dom";
import { SectionHeading } from "@/components/markets/chart-kit";
import { instrumentPath, marketHref, type Instrument } from "@/lib/market-pages";

/** The rest of the market this instrument belongs to, group by group. */
export default function InstrumentLinks({ instrument: { item, market } }: { instrument: Instrument }) {
  const groups = market.groups.map((g) => ({ ...g, links: g.items.flatMap((i) => {
    const to = i.symbol === item.symbol ? null : instrumentPath(i.symbol);
    return to ? [{ to, name: i.name }] : [];
  }) })).filter((g) => g.links.length > 0);
  return (
    <section aria-labelledby="more" className="mt-12 scroll-mt-28">
      <SectionHeading id="more" title={market.type === "country" ? `More from ${market.name}` : `More ${market.name}`} />
      <div className="mt-4 space-y-4">
        {groups.map((g) => (
          <div key={g.id}>
            <h3 className="text-sm font-semibold text-muted-foreground">{g.title}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {g.links.map((l) => <li key={l.to}><Link to={l.to} className="inline-flex min-h-11 items-center rounded-md border bg-card px-3 text-sm transition-colors hover:border-secondary hover:text-secondary md:min-h-9">{l.name}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm"><Link to={marketHref(market.slug)} className="font-medium text-secondary underline-offset-4 hover:underline">{market.heading}</Link></p>
    </section>
  );
}
