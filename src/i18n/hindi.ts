import type { Dictionary } from "./dom-translate";
// A plain JSON asset, fetched only by Hindi readers: as a JS chunk it would enter the
// service worker's precache and every English visitor would download it too.
import dictionaryUrl from "./hi.json?url";

let pending: Promise<Dictionary> | null = null;

/** The English -> Hindi dictionary, and the Devanagari face of IBM Plex (subset only). */
export function loadHindi(): Promise<Dictionary> {
  pending ??= Promise.all([
    fetch(dictionaryUrl).then((r) => {
      if (!r.ok) throw new Error(`Hindi dictionary: HTTP ${r.status}`);
      return r.json() as Promise<Dictionary>;
    }),
    import("@fontsource/ibm-plex-sans-devanagari/devanagari-400.css"),
    import("@fontsource/ibm-plex-sans-devanagari/devanagari-500.css"),
    import("@fontsource/ibm-plex-sans-devanagari/devanagari-600.css"),
  ]).then(([dict]) => dict);
  // A failed load may be retried on the next switch.
  pending.catch(() => { pending = null; });
  return pending;
}
