import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { isPrerender } from "@/lib/prerender";
import { cn } from "@/lib/utils";

/** Words that say nothing about which company it is, skipped when picking initials. */
const FILLER_WORDS = new Set(["the", "ltd", "ltd.", "limited", "pvt", "pvt.", "private", "&", "and", "of", "india", "(india)"]);

/** Tile size and corner, plus the image's inner padding (kept small so the mark fills the tile). */
const SIZES = {
  sm: { tile: "size-11 rounded-xl text-base", pad: "p-1" },
  md: { tile: "size-14 rounded-2xl text-lg", pad: "p-1.5" },
  lg: { tile: "size-14 rounded-2xl text-xl sm:size-20 sm:text-2xl", pad: "p-1.5 sm:p-2" },
} as const;

type LogoSize = keyof typeof SIZES;

/** Up to two initials from the meaningful words of a company name: "Tata Consultancy Services" -> "TC". */
export function companyInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => !FILLER_WORDS.has(w.toLowerCase()));
  const picked = (words.length ? words : name.trim().split(/\s+/)).slice(0, 2);
  return picked.map((w) => w.replace(/[^A-Za-z0-9]/g, "")[0] ?? "").join("").toUpperCase() || "?";
}

/** Where the nightly job (scripts/host-company-logos.mts) publishes a stock's logo. */
export function logoUrl(symbol: string): string {
  return `/logos/${encodeURIComponent(symbol)}.webp`;
}

/**
 * Each IPO's logo file: { [ipo slug]: file name }, written by the same job. A missing file is an
 * error, not an empty map: the prerender captures pages against a local server with no /logos/,
 * and an empty map stored as success was shipped in every IPO page and kept for 6 hours, so no
 * IPO logo ever showed (Dec 2026). Failed queries are not shipped (src/lib/prerender.ts).
 */
export async function fetchIpoLogoMap(): Promise<Record<string, string>> {
  const res = await fetch("/logos/ipo.json");
  if (!res.ok) throw new Error(`ipo logo map: HTTP ${res.status}`);
  const data: unknown = await res.json().catch(() => ({}));
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  return Object.fromEntries(Object.entries(data).filter((e): e is [string, string] => typeof e[1] === "string"));
}

/**
 * Every key with a logo file (stocks, ipo-<slug>, unlisted-<slug>), written by the logo job. With it
 * a company without a logo never requests one, so there are no 404s in the console. Like the IPO
 * map, a missing file is an error, so a prerender never ships an empty index.
 */
export async function fetchLogoIndex(): Promise<string[]> {
  const res = await fetch("/logos/index.json");
  if (!res.ok) throw new Error(`logo index: HTTP ${res.status}`);
  const data: unknown = await res.json();
  return Array.isArray(data) ? data.filter((k): k is string => typeof k === "string") : [];
}

const toSet = (keys: string[]) => new Set(keys);

/** The stock symbol whose logo an IPO uses, once it has listed and been matched; else undefined. */
export function useIpoLogoSymbol(slug: string): string | undefined {
  const { data } = useQuery({ queryKey: ["ipo-logo-map"], queryFn: fetchIpoLogoMap, staleTime: 6 * 60 * 60_000, retry: false });
  return data?.[slug];
}

interface CompanyLogoProps {
  name: string;
  /** NSE symbol: the logo is looked up at /logos/<symbol>.webp. Without one, initials only. */
  symbol?: string | null;
  /** Used when the index has no logo for `symbol`: a company that listed keeps its unlisted-<slug> logo. */
  fallbackSymbol?: string;
  size?: LogoSize;
  className?: string;
}

/**
 * A company's mark beside its name. The initials tile renders at once; the logo,
 * if the nightly job found one, fades in over it after it loads, so there is never
 * a broken image or a layout shift, and a missing logo (404) just leaves the
 * initials. Decorative: the name is always written next to it.
 */
export function CompanyLogo({ name, symbol: ownSymbol, fallbackSymbol, size = "md", className }: CompanyLogoProps) {
  const [state, setState] = useState<"loading" | "loaded" | "missing">("loading");
  const { data: index, isError } = useQuery({ queryKey: ["logo-index"], queryFn: fetchLogoIndex, staleTime: 6 * 60 * 60_000, retry: false, select: toSet });
  const symbol = index && ownSymbol && !index.has(ownSymbol) ? fallbackSymbol ?? ownSymbol : ownSymbol ?? fallbackSymbol;
  // Ask for the file only when the index lists it; without an index (it failed), try anyway -
  // except in a prerender, whose local server has no /logos: a guessed <img> baked into the
  // static page would 404 for every visitor (94 of them on /unlisted-space, Dec 2026).
  const listed = symbol ? (index ? index.has(symbol) : isError && !isPrerender()) : false;
  const showImage = listed && state !== "missing";

  return (
    <span aria-hidden className={cn("relative grid shrink-0 place-items-center overflow-hidden font-semibold", SIZES[size].tile, className)}>
      <span className={cn("absolute inset-0 grid place-items-center bg-secondary/10 text-secondary transition-opacity duration-base", state === "loaded" && "opacity-0")}>
        {companyInitials(name)}
      </span>
      {showImage && symbol && (
        <img
          src={logoUrl(symbol)}
          alt=""
          width={128}
          height={128}
          loading="lazy"
          decoding="async"
          onLoad={() => setState("loaded")}
          onError={() => setState("missing")}
          className={cn(
            "relative size-full bg-white object-contain ring-1 ring-inset ring-border transition-opacity duration-base",
            SIZES[size].pad,
            state === "loaded" ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </span>
  );
}

interface IpoLogoProps {
  slug: string;
  name: string;
  size?: LogoSize;
  className?: string;
}

/** An IPO's mark: its stock's logo once listed and matched, otherwise initials. */
export function IpoLogo({ slug, name, size, className }: IpoLogoProps) {
  return <CompanyLogo name={name} symbol={useIpoLogoSymbol(slug)} size={size} className={className} />;
}
