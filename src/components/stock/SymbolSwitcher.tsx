import { useEffect, useState } from "react";
import StockSearchDialog from "@/components/stock/StockSearchDialog";

export default function SymbolSwitcher() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K"
        className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-[transform,background-color,color] duration-fast ease-out hover:bg-muted hover:text-foreground active:scale-[0.97] md:h-8"
      >
        Switch stock <kbd aria-hidden="true" className="hidden font-mono md:inline">⌘K</kbd>
      </button>
      <StockSearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
