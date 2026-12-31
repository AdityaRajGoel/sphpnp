import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { themePath } from "@/data/themes";
import { themesOf } from "@/lib/themes";

/** On a company's page: the themes it is part of, and what it does in each. */
export default function ThemeChips({ symbol }: { symbol: string }) {
  const found = themesOf(symbol);
  if (found.length === 0) return null;
  return (
    <Card role="region" aria-labelledby="in-themes" className="p-4 sm:p-5">
      <h2 id="in-themes" className="font-semibold">Part of these themes</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {found.map(({ theme, step, placement }) => (
          <li key={theme.slug}>
            <Link to={`${themePath(theme.slug)}#${step.id}`} className="group block h-full rounded-md border px-3.5 py-3 hover:border-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="block text-sm font-medium group-hover:text-secondary"><span>{theme.title}</span>{" · "}<span>{step.title}</span></span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{placement.makes}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
