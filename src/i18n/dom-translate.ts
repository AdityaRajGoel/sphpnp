/**
 * Page translation from a fixed English -> Hindi dictionary, applied to the live DOM.
 *
 * Most of the site's copy is plain JSX, not t() keys, so this swaps visible text in place:
 * text node values and a few attributes only. It never adds, removes or wraps nodes, so
 * React's own references stay valid (browser translators that wrap text in <font> are what
 * break React apps). A MutationObserver re-applies it as React renders, and stop() puts the
 * English back. Prices, names and other data are not in the dictionary and stay as they are.
 */

export type Dictionary = Readonly<Record<string, string>>;

const PLACEHOLDER = /\{(\d+)\}/g;
const HAS_LETTERS = /[A-Za-z]{2}/;
const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE", "META", "LINK", "TEMPLATE"]);
const NO_TRANSLATE = '[translate="no"], .notranslate, [data-no-translate]';

const MONTHS: Readonly<Record<string, string>> = {
  jan: "जनवरी", feb: "फ़रवरी", mar: "मार्च", apr: "अप्रैल", may: "मई", jun: "जून",
  jul: "जुलाई", aug: "अगस्त", sep: "सितंबर", oct: "अक्टूबर", nov: "नवंबर", dec: "दिसंबर",
};
/** Dates as the site prints them ("17 Dec 2026", "Dec 2026"), else a number: one token, left to right. */
const TOKEN = /\b(?:(\d{1,2}) )?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?: (\d{4}))?\b|[+\-−]?\d[\d,]*(?:\.\d+)?/g;

/** "17 Dec 2026" -> "17 दिसंबर 2026". */
function hindiDate(day: string | undefined, month: string, year: string | undefined): string {
  return [day, MONTHS[month.toLowerCase()], year].filter(Boolean).join(" ");
}

/** Hindi month names in a text that has no translation of its own: "25 Dec 2026, 1:49 pm". */
const withHindiDates = (text: string): string =>
  text.replace(TOKEN, (whole, day?: string, month?: string, year?: string) => (month && (day || year) ? hindiDate(day, month, year) : whole));

/** The Hindi for one piece of text (exact phrase, or a phrase with numbers or dates), or null. */
export function translateText(text: string, dict: Dictionary): string | null {
  const core = text.replace(/\s+/g, " ").trim();
  if (!core || !HAS_LETTERS.test(core)) return null;
  const lead = text.match(/^\s*/)?.[0] ?? "";
  const trail = text.slice(lead.length).match(/\s*$/)?.[0] ?? "";
  const exact = dict[core];
  if (exact !== undefined) return lead + exact + trail;

  // Numbers and dates become {0}, {1}... in reading order: "Bought ₹{0} cr, {1}".
  const values: string[] = [];
  let onlyDate = false;
  const template = core.replace(TOKEN, (whole, day?: string, month?: string, year?: string) => {
    if (month === undefined) return `{${values.push(whole) - 1}}`;
    if (!day && !year) return whole; // a bare "May" is a word, not a date
    onlyDate = whole === core;
    return `{${values.push(hindiDate(day, month, year)) - 1}}`;
  });
  if (values.length === 0) return null;
  if (onlyDate) return lead + values[0] + trail;
  const hindi = dict[template];
  if (hindi === undefined) return null;
  return lead + hindi.replace(PLACEHOLDER, (m, i) => values[Number(i)] ?? m) + trail;
}

type Pattern = { regex: RegExp; hindi: string; /** Letters outside the placeholders. */ literal: number; /** The longest fixed wording, for a quick look before the regex. */ fixed: string };

/** Patterns that begin and end with a value, tried last: "{0} last traded at ₹{1}". */
const INNER = "M:";
/** Below this the fixed wording is too short to tell a sentence by ("{0} of {1}"). */
const MIN_INNER = 12;

/** Template keys indexed by their first or last literal word: "Open {0} stock page" under F:Open. */
function buildPatternIndex(dict: Dictionary): Map<string, Pattern[]> {
  const index = new Map<string, Pattern[]>();
  for (const [en, hindi] of Object.entries(dict)) {
    if (!PLACEHOLDER.test(en)) continue;
    PLACEHOLDER.lastIndex = 0;
    const words = en.split(" ");
    const first = words[0];
    const last = words[words.length - 1];
    const key = !first.includes("{") && /[A-Za-z]{2}/.test(first) ? `F:${first}`
      : !last.includes("{") && /[A-Za-z]{2}/.test(last) ? `L:${last}` : null;
    const parts = en.split(/\{\d+\}/);
    const fixed = parts.reduce((a, b) => (b.length > a.length ? b : a), "");
    if (!key && fixed.length < MIN_INNER) continue; // "{0} of {1}" style keys are left to the number matcher
    const source = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const order = [...en.matchAll(/\{(\d+)\}/g)].map((m) => m[1]);
    let body = source[0];
    order.forEach((n, i) => { body += `(?<p${n}_${i}>.+?)` + source[i + 1]; });
    const bucket = index.get(key ?? INNER) ?? [];
    bucket.push({ regex: new RegExp(`^${body}$`), hindi, literal: en.replace(PLACEHOLDER, "").length, fixed });
    index.set(key ?? INNER, bucket);
  }
  // The most exact wording first: "What is the {0} price today?" before "What is {0}".
  index.forEach((bucket) => bucket.sort((a, b) => b.literal - a.literal));
  return index;
}

const patternCache = new WeakMap<Dictionary, Map<string, Pattern[]>>();

/**
 * A phrase with a name inside ("Open Hindustan Petroleum stock page") against the dictionary's
 * patterns ("Open {0} stock page"). The name stays in English; dates and numbers in it are
 * converted as translateText would. Null when no pattern fits.
 */
export function translatePattern(text: string, dict: Dictionary): string | null {
  const core = text.replace(/\s+/g, " ").trim();
  if (!core) return null;
  let index = patternCache.get(dict);
  if (!index) {
    index = buildPatternIndex(dict);
    patternCache.set(dict, index);
  }
  const words = core.split(" ");
  const candidates = [...(index.get(`F:${words[0]}`) ?? []), ...(index.get(`L:${words[words.length - 1]}`) ?? []), ...(index.get(INNER) ?? [])];
  for (const { regex, hindi, fixed } of candidates) {
    if (!core.includes(fixed)) continue;
    const m = core.match(regex);
    if (!m?.groups) continue;
    const values: Record<string, string> = {};
    for (const [name, value] of Object.entries(m.groups)) {
      const n = name.slice(1, name.indexOf("_"));
      values[n] = translateText(value, dict) ?? withHindiDates(value);
    }
    const lead = text.match(/^\s*/)?.[0] ?? "";
    const trail = text.slice(lead.length).match(/\s*$/)?.[0] ?? "";
    return lead + hindi.replace(PLACEHOLDER, (whole, n) => values[n] ?? whole) + trail;
  }
  return null;
}

type Written = { original: string; written: string };

export class DomTranslator {
  private readonly texts = new WeakMap<Text, Written>();
  private readonly attrs = new WeakMap<Element, Map<string, Written>>();
  private readonly touched = new Set<WeakRef<Node>>();
  private observer: MutationObserver | null = null;

  constructor(
    private readonly root: Element,
    private readonly dict: Dictionary,
  ) {}

  /** Hindi for one text: dictionary phrase, numbers and dates, then name patterns. */
  translate(text: string): string | null {
    return translateText(text, this.dict) ?? translatePattern(text, this.dict);
  }

  start(): void {
    if (this.observer) return;
    this.translateTree(this.root);
    this.observer = new MutationObserver((records) => this.onMutations(records));
    this.observer.observe(this.root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRIBUTES],
    });
  }

  /** Stops watching and puts back every English string this translator replaced. */
  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    for (const ref of this.touched) {
      const node = ref.deref();
      if (node instanceof Text) {
        const w = this.texts.get(node);
        if (w && node.nodeValue === w.written) node.nodeValue = w.original;
        this.texts.delete(node);
      } else if (node instanceof Element) {
        for (const [name, w] of this.attrs.get(node) ?? []) {
          if (node.getAttribute(name) === w.written) node.setAttribute(name, w.original);
        }
        this.attrs.delete(node);
      }
    }
    this.touched.clear();
  }

  private onMutations(records: MutationRecord[]): void {
    const parents = new Set<Element>();
    for (const r of records) {
      if (r.type === "characterData") {
        if (r.target.parentElement) parents.add(r.target.parentElement);
      } else if (r.type === "attributes") {
        if (r.target instanceof Element && r.attributeName) this.translateAttribute(r.target, r.attributeName);
      } else {
        r.addedNodes.forEach((n) => {
          if (n instanceof Element) this.translateTree(n);
          else if (n.parentElement) parents.add(n.parentElement);
        });
      }
    }
    parents.forEach((p) => this.translateTextChildren(p));
  }

  private skipped(el: Element): boolean {
    return SKIP_TAGS.has(el.tagName) || el.closest(NO_TRANSLATE) !== null;
  }

  private translateTree(start: Element): void {
    if (this.skipped(start)) return;
    const parents = new Set<Element>([start]);
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (this.skipped(n as Element) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) parents.add(n as Element);
    parents.forEach((el) => {
      this.translateTextChildren(el);
      ATTRIBUTES.forEach((name) => this.translateAttribute(el, name));
    });
  }

  /** English as React last wrote it: our own Hindi maps back to its original. */
  private source(node: Text): string {
    const w = this.texts.get(node);
    return w && node.nodeValue === w.written ? w.original : node.nodeValue ?? "";
  }

  private write(node: Text, original: string, value: string): void {
    this.texts.set(node, { original, written: value });
    this.touched.add(new WeakRef(node));
    if (node.nodeValue !== value) node.nodeValue = value;
  }

  private translateTextChildren(el: Element): void {
    if (this.skipped(el)) return;
    const children = [...el.childNodes];
    const texts = children.filter((c): c is Text => c instanceof Text);
    if (texts.length === 0) return;
    const sources = texts.map((t) => this.source(t));

    // React splits "Updated {mins} min ago" into sibling text nodes: try the whole sentence first.
    if (texts.length > 1 && texts.length === children.length) {
      const whole = this.translate(sources.join(""));
      if (whole !== null) {
        texts.forEach((t, i) => this.write(t, sources[i], i === 0 ? whole : ""));
        return;
      }
    }
    texts.forEach((t, i) => {
      const hindi = this.translate(sources[i]);
      if (hindi !== null) this.write(t, sources[i], hindi);
      else if (this.texts.has(t)) this.write(t, sources[i], sources[i]);
    });
  }

  private translateAttribute(el: Element, name: string): void {
    const current = el.getAttribute(name);
    if (current === null || this.skipped(el)) return;
    let written = this.attrs.get(el);
    const prior = written?.get(name);
    const original = prior && current === prior.written ? prior.original : current;
    const hindi = this.translate(original);
    if (hindi === null || hindi === current) return;
    if (!written) {
      written = new Map();
      this.attrs.set(el, written);
      this.touched.add(new WeakRef(el));
    }
    written.set(name, { original, written: hindi });
    el.setAttribute(name, hindi);
  }
}
