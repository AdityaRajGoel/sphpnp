import { openSiteSearch } from "@/components/search/site-search-events";

export default function SymbolSwitcher() {
  return (
    <button
      type="button"
      onClick={openSiteSearch}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K"
      className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-[transform,background-color,color] duration-fast ease-out hover:bg-muted hover:text-foreground active:scale-[0.97] md:h-8"
    >
      Switch stock <kbd aria-hidden="true" className="hidden font-mono md:inline">⌘K</kbd>
    </button>
  );
}
