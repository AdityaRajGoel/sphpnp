import type { ThemeStep } from "@/data/themes";

/** The steps in order, each a jump to its table. */
export default function StepFlow({ steps }: { steps: readonly ThemeStep[] }) {
  return (
    <ol aria-label="The steps, in order" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="group flex h-full gap-3 rounded-lg border bg-card p-4 hover:border-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span aria-hidden="true" className="pt-0.5 text-sm font-semibold tabular-nums text-secondary">{i + 1}</span>
            <span className="min-w-0">
              <span className="block font-semibold underline-offset-4 group-hover:underline">{s.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{s.does}</span>
              <span className="mt-1.5 block text-xs text-muted-foreground">{s.companies.length} {s.companies.length === 1 ? "company" : "companies"}</span>
            </span>
          </a>
        </li>
      ))}
    </ol>
  );
}
