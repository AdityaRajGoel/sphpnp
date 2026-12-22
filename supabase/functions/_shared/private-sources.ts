/**
 * The two private price services behind the unlisted pages. This repository is public and
 * the services are not named on the site, so their names and addresses are server settings
 * (functions.env), never code:
 *
 *   UNLISTED_SOURCE_A_NAME, UNLISTED_SOURCE_A_LIST_URL
 *   UNLISTED_SOURCE_B_NAME, UNLISTED_SOURCE_B_LIST_URL, UNLISTED_SOURCE_B_COMPANY_URL
 *
 * The name is also half the key of unlisted_market_quotes (source, match_key): changing
 * one leaves the old rows behind as duplicates.
 *
 * The same names drive the filter that keeps them out of page text, so a sync that stores
 * text must call requirePrivateSources() first. Without it a missing setting would switch
 * the filter off without anyone noticing.
 */

export interface PriceSource {
  name: string;
  /** The page that carries the price list. */
  listUrl: string;
  /** A company's own page is `${companyUrl}/${slug}`. */
  companyUrl: string;
}

export interface PrivateSources {
  a: PriceSource;
  b: PriceSource;
}

type ReadEnv = (key: string) => string | undefined;

/** Deno in the edge functions, Node in scripts and tests, neither in the browser. */
const readEnv: ReadEnv = (key) => {
  const g = globalThis as {
    Deno?: { env: { get: ReadEnv } };
    process?: { env?: Record<string, string | undefined> };
  };
  return g.Deno ? g.Deno.env.get(key) : g.process?.env?.[key];
};

const trimSlash = (url: string) => url.replace(/\/+$/, "");

/** The configured sources. Throws, listing the setting names only, when any is missing. */
export function requirePrivateSources(env: ReadEnv = readEnv): PrivateSources {
  const missing: string[] = [];
  const read = (key: string) => {
    const value = env(key)?.trim();
    if (!value) missing.push(key);
    return value ?? "";
  };
  const aList = read("UNLISTED_SOURCE_A_LIST_URL");
  const sources = {
    a: { name: read("UNLISTED_SOURCE_A_NAME"), listUrl: aList, companyUrl: trimSlash(aList) },
    b: {
      name: read("UNLISTED_SOURCE_B_NAME"),
      listUrl: read("UNLISTED_SOURCE_B_LIST_URL"),
      companyUrl: trimSlash(read("UNLISTED_SOURCE_B_COMPANY_URL")),
    },
  };
  if (missing.length > 0) throw new Error(`Missing server settings: ${missing.join(", ")}`);
  return sources;
}

/** Matches any of the names, in any case and however it is spaced. Null when there are none. */
export function nameFilter(names: Array<string | undefined>): RegExp | null {
  const patterns = names
    .map((name) => (name ?? "").replace(/\s+/g, ""))
    .filter(Boolean)
    .map((name) => [...name].map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s*"));
  return patterns.length > 0 ? new RegExp(patterns.join("|"), "i") : null;
}

const PRIVATE_NAMES = nameFilter([readEnv("UNLISTED_SOURCE_A_NAME"), readEnv("UNLISTED_SOURCE_B_NAME")]);

/** Whether text names either service. Such text never reaches the site. */
export function namesPrivateSource(text: string): boolean {
  return PRIVATE_NAMES?.test(text) ?? false;
}
