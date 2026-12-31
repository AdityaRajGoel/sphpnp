import { Link } from "react-router-dom";
import SectionHeader from "@/components/ui/section-header";
import { themePath } from "@/data/themes";
import type { ThemeLink } from "@/lib/sector-page";

export default function SectorThemes({ sector, themes }: { sector: string; themes: ThemeLink[] }) {
  if (themes.length === 0) return null;
  return (
    <section aria-labelledby="sector-themes" className="mt-8">
      <SectionHeader compact id="sector-themes" title="Themes" description={`Themes on this site that include ${sector} companies.`} />
      <ul aria-labelledby="sector-themes" className="mt-3 flex flex-wrap gap-2">
        {themes.map((t) => (
          <li key={t.slug}>
            <Link to={themePath(t.slug)} className="inline-block rounded-md border px-3 py-1.5 text-sm hover:border-secondary/50 hover:text-secondary">
              {t.title}<span className="ml-2 text-xs text-muted-foreground">{t.count} {sector} stocks</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
