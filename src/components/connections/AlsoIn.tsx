import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { linkStyle } from "@/components/daily/parts";
import type { ExtraLine } from "@/lib/connection-extras";

/** One line for each other place the company turns up. */
export default function AlsoIn({ lines }: { lines: ExtraLine[] }) {
  if (lines.length === 0) return null;
  return (
    <section aria-labelledby="also-in" className="mt-8 scroll-mt-28">
      <SectionHeader compact id="also-in" title="Where else it appears" className="mb-3" />
      <Card className="p-0">
        <ul>
          {lines.map((line) => (
            <li key={line.kind} className="border-b border-border px-4 py-3 text-sm last:border-0">
              <h3 className="font-semibold">{line.label}</h3>
              <ul className="flex flex-wrap gap-x-4">
                {line.links.map((l) => (
                  <li key={l.to}><Link to={l.to} className={`inline-flex min-h-11 items-center text-secondary md:min-h-8 ${linkStyle}`}>{l.name}</Link></li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">{line.source}</p>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}
