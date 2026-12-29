import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { linkStyle } from "@/components/daily/parts";
import { SECTIONS, stepPath, type Connection, type Fact, type Section } from "@/lib/connections";

const SHOWN = 12;
const HEADINGS: Record<Section, { title: string; about: string }> = {
  group: { title: "Group companies", about: "Its parent, subsidiaries, associates and joint ventures, as filings name them." },
  dealings: { title: "Companies it deals with", about: "Named in related-party filings, its own or theirs. These report dealings with companies and people connected to the filer, not all its business." },
  orders: { title: "Customers and suppliers in announced orders", about: "From orders that companies announced to the exchange. Most business is never announced." },
  boards: { title: "Boards it shares", about: "Other listed companies with a director who also sits on this company's board." },
  investors: { title: "Firms in bulk and block deals", about: "Funds and firms that traded its shares in large deals that NSE publishes. The latest ones only." },
};

const source = `inline-flex min-h-11 items-center text-xs text-muted-foreground underline md:min-h-0 ${linkStyle}`;

function FactLine({ fact }: { fact: Fact }) {
  return (
    <li className="text-muted-foreground">
      <span>{fact.text}</span>
      {fact.more?.map((piece) => <span key={piece}> {piece}</span>)}
      {fact.person && <> <Link to={fact.person.href} translate="no" className={`inline-flex min-h-11 items-center font-medium text-foreground underline md:min-h-0 ${linkStyle}`}>{fact.person.name}</Link></>}
      {fact.source && <> {fact.source.url
        ? <a href={fact.source.url} target="_blank" rel="noopener noreferrer" className={source}>{fact.source.label}</a>
        : <Link to="/bulk-block-deals" className={source}>{fact.source.label}</Link>}</>}
    </li>
  );
}

function Entry({ entry, trail }: { entry: Connection; trail: readonly string[] }) {
  const name = "inline-flex min-h-11 items-center font-semibold md:min-h-0";
  return (
    <li className="border-b border-border px-4 py-3 text-sm last:border-0">
      <div className="flex flex-wrap items-center gap-x-4">
        {entry.symbol ? (
          <>
            <Link to={stepPath(entry.symbol, trail)} translate="no" className={`${name} ${linkStyle}`}>{entry.name}</Link>
            <Link to={entry.href!} className={source}>Share page</Link>
          </>
        ) : entry.href ? <Link to={entry.href} translate="no" className={`${name} ${linkStyle}`}>{entry.name}</Link>
          : <span translate="no" className={name}>{entry.name}</span>}
      </div>
      <ul className="space-y-1">
        {entry.facts.map((f) => <FactLine key={`${f.type}-${f.text}-${f.more?.join() ?? ""}-${f.person?.name ?? ""}`} fact={f} />)}
      </ul>
    </li>
  );
}

function Block({ section, entries, trail }: { section: Section; entries: Connection[]; trail: readonly string[] }) {
  const [all, setAll] = useState(false);
  const { title, about } = HEADINGS[section];
  return (
    <section aria-labelledby={`links-${section}`} className="min-w-0 scroll-mt-28">
      <SectionHeader compact id={`links-${section}`} title={title} description={about} className="mb-3" />
      <Card className="p-0">
        <ul>{(all ? entries : entries.slice(0, SHOWN)).map((e) => <Entry key={e.key} entry={e} trail={trail} />)}</ul>
      </Card>
      {entries.length > SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline">
          {all ? "Show fewer" : `Show all ${entries.length}`}
        </button>
      )}
    </section>
  );
}

/** Every linked company, once each, under the first kind of link it has. */
export default function ConnectionsList({ entries, trail }: { entries: Connection[]; trail: readonly string[] }) {
  return (
    <div className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-2">
      {SECTIONS.map((s) => {
        const own = entries.filter((e) => e.section === s);
        return own.length > 0 && <Block key={s} section={s} entries={own} trail={trail} />;
      })}
    </div>
  );
}
