import { useCallback, useRef } from "react";

/**
 * Ref callback for a table that reads as cards on phones (the `stack-table`
 * class in index.css): copies each column heading onto its cells as
 * data-label, which the phone styles print above the value. Re-runs when the
 * table's rows change (sorting, filtering, paging) and when a heading's words
 * do (the Hindi switch rewrites them in place); it writes attributes only and
 * watches none, so it never triggers itself.
 */
export function useStackTable() {
  const observer = useRef<MutationObserver | null>(null);
  return useCallback((table: HTMLTableElement | null) => {
    observer.current?.disconnect();
    if (!table) return;
    const label = () => {
      // The visible heading only: a definition term carries its text for screen readers in .sr-only.
      const visibleText = (cell: HTMLTableCellElement) => {
        const copy = cell.cloneNode(true) as HTMLElement;
        copy.querySelectorAll(".sr-only, [hidden], [role=tooltip]").forEach((el) => el.remove());
        return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
      };
      const heads = [...(table.tHead?.rows[0]?.cells ?? [])].map(visibleText);
      for (const body of table.tBodies) {
        for (const row of body.rows) {
          [...row.cells].forEach((cell, i) => {
            const text = heads[i];
            if (text && cell.dataset.label !== text) cell.dataset.label = text;
          });
        }
      }
    };
    label();
    observer.current = new MutationObserver(label);
    observer.current.observe(table, { childList: true, subtree: true });
    if (table.tHead) observer.current.observe(table.tHead, { childList: true, characterData: true, subtree: true });
  }, []);
}
