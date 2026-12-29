import { Link } from "react-router-dom";
import SectionHeader from "@/components/ui/section-header";

/** The whole-market lists of what companies and their owners filed; each page links to the others. */
const PAGES = [
  { href: "/large-holders", title: "Large holders", about: "Who crossed 5% of a company, or moved by 2% or more." },
  { href: "/insider-trades", title: "Insider trades", about: "Promoters, directors and staff trading their own company's shares." },
  { href: "/bulk-block-deals", title: "Bulk and block deals", about: "The largest single trades of each day." },
  { href: "/credit-ratings", title: "Credit ratings", about: "What rating agencies said about company debt." },
  { href: "/orders-and-deals", title: "Orders and deals", about: "Orders won and companies bought, as announced." },
];

export default function FilingLinks({ here }: { here: string }) {
  return (
    <nav aria-labelledby="other-filings" className="mt-12">
      <SectionHeader compact id="other-filings" title="Other filings across the market" className="mb-3" />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {PAGES.filter((p) => p.href !== here).map((p) => (
          <li key={p.href}>
            <Link to={p.href} className="block h-full rounded-md border bg-card p-4 transition-colors hover:border-secondary">
              <span className="block text-sm font-semibold">{p.title}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{p.about}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
