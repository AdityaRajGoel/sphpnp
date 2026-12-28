import { Link } from "react-router-dom";
import { ChevronRight, Home } from "lucide-react";

type BreadcrumbItem = {
  name: string;
  url?: string;
};

type VisibleBreadcrumbsProps = {
  items: BreadcrumbItem[];
  className?: string;
  /** Inside a <main> that has its own width and padding: no second set, so the trail lines up with the content. */
  inset?: boolean;
};

/**
 * Visible breadcrumb navigation bar.
 * Schema is handled separately by SEOHead - this is purely the UI element.
 */
const VisibleBreadcrumbs = ({ items, className = "", inset = false }: VisibleBreadcrumbsProps) => {
  if (!items || items.length === 0) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className={`${inset ? "pb-3" : "container mx-auto px-4 py-3"} ${className}`}
    >
      {/* One line, never wrapped: the last crumb is often a name that loads late
          (a stock page shows "TCS" until "Tata Consultancy Services (TCS)"
          arrives), and wrapping it onto a second line shifted the whole page
          down on phones. The last crumb truncates instead, down to a few letters;
          only then do the ones in the middle give way, so a long trail still
          ends inside a 320 px screen. */}
      <ol className="flex items-center gap-1 text-sm text-muted-foreground">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          const isHome = index === 0 && item.name === "Home";

          return (
            <li key={index} className={`flex items-center gap-1 ${isLast ? "min-w-14 shrink-[999]" : isHome ? "shrink-0" : "min-w-0"}`}>
              {index > 0 && (
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />
              )}
              {isLast || !item.url ? (
                <span
                  className="min-w-0 font-medium text-foreground truncate"
                  aria-current="page"
                >
                  {isHome && <Home className="w-3.5 h-3.5 inline-block mr-1 -mt-0.5" />}
                  {item.name}
                </span>
              ) : (
                <Link
                  to={item.url}
                  className={`tap-area hover:text-secondary transition-colors truncate max-w-[200px] ${isHome ? "inline-flex items-center gap-1" : "min-w-0"}`}
                >
                  {isHome && <Home className="w-3.5 h-3.5 flex-shrink-0" />}
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default VisibleBreadcrumbs;
