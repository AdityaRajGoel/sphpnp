import { useSyncExternalStore } from "react";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  DEFAULT_FILTERS,
  GMP_BAND_OPTIONS,
  LISTING_WINDOW_OPTIONS,
  type BoardFilter,
  type IpoFilters,
  type StatusFilter,
} from "@/lib/ipo-filters";
import type { Ipo } from "@/lib/ipo";

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "open", label: "Open now" },
  { id: "upcoming", label: "Upcoming" },
  { id: "closed", label: "Closed" },
  { id: "listed", label: "Listed" },
];

const BOARD_OPTIONS: { id: BoardFilter; label: string }[] = [
  { id: "all", label: "All boards" },
  { id: "mainboard", label: "Mainboard" },
  { id: "sme", label: "SME" },
];

type Props = {
  filters: IpoFilters;
  onChange: (filters: IpoFilters) => void;
  counts: Partial<Record<Ipo["status"], number>>;
};

const SM_QUERY = "(min-width: 640px)";
const subscribeSm = (cb: () => void) => {
  const mql = window.matchMedia(SM_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
};
/** The long search hint is cut mid-word on a phone, so it only shows from the sm breakpoint up. */
const useWide = () => useSyncExternalStore(subscribeSm, () => window.matchMedia(SM_QUERY).matches, () => true);

/**
 * Sector is deliberately absent: it is not a column the reconciled `ipos`
 * table carries from any of the three sources, and inventing one from the
 * name would be exactly the kind of fabricated field this codebase has had
 * to rip out before.
 */
export default function IPOFilterBar({ filters, onChange, counts }: Props) {
  const wide = useWide();
  const isDefault = JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS);

  return (
    <div className="space-y-3">
    {/* Search covers the whole archive, so an IPO from last year is one word away. */}
    <div role="search" className="relative max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        value={filters.query}
        onChange={(e) => onChange({ ...filters, query: e.target.value })}
        placeholder={wide ? "Search IPOs by company or NSE symbol" : "Search IPOs"}
        aria-label="Search IPOs by company or NSE symbol"
        className="h-11 pl-9 pr-9"
        maxLength={80}
        autoComplete="off"
        enterKeyHint="search"
      />
      {filters.query && (
        <button
          type="button"
          onClick={() => onChange({ ...filters, query: "" })}
          aria-label="Clear search"
          className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mr-1">
        <Filter className="w-3.5 h-3.5" />
        Filters
      </div>

      <div className="flex gap-1.5 overflow-x-auto">
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.id}
            onClick={() => onChange({ ...filters, status: option.id })}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
              filters.status === option.id ? "bg-secondary text-secondary-foreground" : "border border-border text-muted-foreground hover:text-foreground"
            }`}
          >
            {option.label}
            {option.id !== "all" && counts[option.id] !== undefined && (
              <span className="ml-1.5 text-xs">{counts[option.id]}</span>
            )}
          </button>
        ))}
      </div>

      <Select value={filters.board} onValueChange={(value: BoardFilter) => onChange({ ...filters, board: value })}>
        <SelectTrigger className="h-9 w-[136px] text-sm"><SelectValue /></SelectTrigger>
        <SelectContent>{BOARD_OPTIONS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
      </Select>

      <Select value={filters.gmpBand} onValueChange={(value) => onChange({ ...filters, gmpBand: value as IpoFilters["gmpBand"] })}>
        <SelectTrigger className="h-9 w-[152px] text-sm"><SelectValue /></SelectTrigger>
        <SelectContent>{GMP_BAND_OPTIONS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
      </Select>

      <Select value={filters.listingWindow} onValueChange={(value) => onChange({ ...filters, listingWindow: value as IpoFilters["listingWindow"] })}>
        <SelectTrigger className="h-9 w-[168px] text-sm"><SelectValue /></SelectTrigger>
        <SelectContent>{LISTING_WINDOW_OPTIONS.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}</SelectContent>
      </Select>

      {!isDefault && (
        <Button variant="ghost" size="sm" onClick={() => onChange(DEFAULT_FILTERS)} className="text-muted-foreground">
          <X className="w-3.5 h-3.5" /> Clear
        </Button>
      )}
    </div>
    </div>
  );
}
