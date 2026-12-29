import type { OfficialFigure } from "@/data/themes";

/** Government figures that size the field, each with its date and the page it was read from. */
export default function OfficialFigures({ figures }: { figures: readonly OfficialFigure[] }) {
  return (
    <ul aria-label="Official figures" className="grid gap-x-8 gap-y-5 border-y py-5 sm:grid-cols-2 lg:grid-cols-3">
      {figures.map((f) => (
        <li key={f.label} className="min-w-0">
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{f.value}</p>
          <p className="mt-1 text-sm">{f.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            <span>{f.asOf}</span>{" · "}<a href={f.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{f.source}</a>
          </p>
        </li>
      ))}
    </ul>
  );
}
