import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import type { Sign } from "@/lib/sector-signs";

export default function VitalSigns({ signs }: { signs: Sign[] }) {
  if (signs.length === 0) return null;
  return (
    <section aria-labelledby="vital-signs" className="mt-8">
      <SectionHeader compact id="vital-signs" title="Vital signs" description="Published figures for the industry. They describe the industry, not any share price." />
      <ul aria-labelledby="vital-signs" className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {signs.map((s) => (
          <li key={s.id} className="min-w-0">
            <Card className="flex h-full flex-col p-4">
              <h3 className="text-sm font-semibold">{s.label}</h3>
              <p className="mt-1 text-xl font-bold tabular-nums">{s.value}</p>
              {s.changeText && <p className="text-sm tabular-nums">{s.changeText}</p>}
              {s.yearAgo && <p className="text-xs tabular-nums text-muted-foreground">A year earlier: {s.yearAgo}</p>}
              <p className="mt-1.5 text-xs text-muted-foreground">{s.explains}</p>
              <p className="mt-auto pt-2 text-xs text-muted-foreground">Source: {s.source}, {s.period}</p>
              <Link to={s.href} className="mt-1 text-xs font-medium underline underline-offset-4">
                See in full<span className="sr-only">: {s.label}</span>
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
