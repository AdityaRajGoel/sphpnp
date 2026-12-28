import { afterEach, describe, expect, it } from "vitest";
import { DomTranslator, translateText, translatePattern } from "@/i18n/dom-translate";

const DICT = {
  "Market cap": "बाज़ार पूंजीकरण",
  "Updated {0} min ago": "{0} मिनट पहले अपडेट हुआ",
  "{0} of {1} stocks rose": "{1} में से {0} शेयर चढ़े",
  "Search stocks": "शेयर खोजें",
  "Learn more": "और जानें",
  "Latest NSE close, {0}": "NSE का ताज़ा बंद भाव, {0}",
  "Bought ₹{0} cr, {1}": "₹{0} करोड़ की खरीद, {1}",
  "Open {0} stock page": "{0} का स्टॉक पेज खोलें",
  "{0}: view financials": "{0}: वित्तीय विवरण देखें",
  "Add {0} to chart comparison": "{0} को चार्ट तुलना में जोड़ें",
};

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("translateText", () => {
  it("translates an exact phrase and keeps the surrounding spaces", () => {
    expect(translateText("  Market cap ", DICT)).toBe("  बाज़ार पूंजीकरण ");
  });

  it("fills numbers into a template, in Hindi word order", () => {
    expect(translateText("Updated 5 min ago", DICT)).toBe("5 मिनट पहले अपडेट हुआ");
    expect(translateText("1,204 of 2,050 stocks rose", DICT)).toBe("2,050 में से 1,204 शेयर चढ़े");
  });

  it("prints dates with Hindi month names, alone or inside a sentence", () => {
    expect(translateText("17 Dec 2026", DICT)).toBe("17 दिसंबर 2026");
    expect(translateText("Latest NSE close, 17 Dec 2026", DICT)).toBe("NSE का ताज़ा बंद भाव, 17 दिसंबर 2026");
    expect(translateText("Bought ₹3,029 cr, 17 Dec 2026", DICT)).toBe("₹3,029 करोड़ की खरीद, 17 दिसंबर 2026");
  });

  it("fills names into a pattern, keeping the name in English", () => {
    const t = new DomTranslator(document.body, DICT);
    expect(t.translate("Open Hindustan Petroleum stock page")).toBe("Hindustan Petroleum का स्टॉक पेज खोलें");
    expect(t.translate("HINDPETRO Hindustan Petroleum: view financials")).toBe("HINDPETRO Hindustan Petroleum: वित्तीय विवरण देखें");
    expect(t.translate("Add NTPC to chart comparison")).toBe("NTPC को चार्ट तुलना में जोड़ें");
    expect(t.translate("Open the door")).toBeNull();
  });

  it("fills a pattern that begins and ends with a value", () => {
    const dict = { "{0} last traded at ₹{1} (NSE, as of {2}).": "{0} आखिरी बार ₹{1} पर ट्रेड हुआ (NSE, {2} तक)।", "{0} of {1}": "WRONG" };
    expect(translatePattern("Syngene International last traded at ₹445.65 (NSE, as of 28 Dec 2026).", dict))
      .toBe("Syngene International आखिरी बार ₹445.65 पर ट्रेड हुआ (NSE, 28 दिसंबर 2026 तक)।");
    expect(translatePattern("Bank of India", dict)).toBeNull();
  });

  it("takes the most exact pattern, whatever order the dictionary has them in", () => {
    const t = new DomTranslator(document.body, { "What is {0}": "{0} क्या है", "What is the {0} price today?": "आज {0} का भाव क्या है?", "Market rate at {0}": "{0} की बाज़ार दर" });
    expect(t.translate("What is the gold price today?")).toBe("आज gold का भाव क्या है?");
    expect(t.translate("What is EBITDA")).toBe("EBITDA क्या है");
    expect(t.translate("Market rate at 25 Dec 2026, 1:49 pm")).toBe("25 दिसंबर 2026, 1:49 pm की बाज़ार दर");
  });

  it("returns null for text it does not know, data and blanks", () => {
    expect(translateText("RELIANCE", DICT)).toBeNull();
    expect(translateText("₹2,941.50", DICT)).toBeNull();
    expect(translateText("   ", DICT)).toBeNull();
  });
});

describe("DomTranslator", () => {
  let translator: DomTranslator | null = null;
  afterEach(() => {
    translator?.stop();
    translator = null;
    document.body.innerHTML = "";
  });

  it("translates text and attributes, skips no-translate areas, and restores English on stop", () => {
    document.body.innerHTML = `
      <h2>Market cap</h2>
      <input placeholder="Search stocks">
      <a aria-label="Learn more" href="/x">x</a>
      <span translate="no">Market cap</span>
      <script>var s = "Market cap"</script>`;
    translator = new DomTranslator(document.body, DICT);
    translator.start();
    expect(document.querySelector("h2")?.textContent).toBe("बाज़ार पूंजीकरण");
    expect(document.querySelector("input")?.getAttribute("placeholder")).toBe("शेयर खोजें");
    expect(document.querySelector("a")?.getAttribute("aria-label")).toBe("और जानें");
    expect(document.querySelector("span")?.textContent).toBe("Market cap");
    expect(document.querySelector("script")?.textContent).toContain("Market cap");

    translator.stop();
    translator = null;
    expect(document.querySelector("h2")?.textContent).toBe("Market cap");
    expect(document.querySelector("input")?.getAttribute("placeholder")).toBe("Search stocks");
  });

  it("joins React's split text nodes into one sentence, and follows later updates", async () => {
    // React renders "Updated {mins} min ago" as three sibling text nodes.
    const p = document.createElement("p");
    const parts = ["Updated ", "5", " min ago"].map((s) => document.createTextNode(s));
    parts.forEach((t) => p.appendChild(t));
    document.body.appendChild(p);
    translator = new DomTranslator(document.body, DICT);
    translator.start();
    expect(p.textContent).toBe("5 मिनट पहले अपडेट हुआ");

    parts[1].nodeValue = "7"; // what React does when the number changes
    await flush();
    expect(p.textContent).toBe("7 मिनट पहले अपडेट हुआ");

    translator.stop();
    translator = null;
    expect(p.textContent).toBe("Updated 7 min ago");
  });

  it("translates text React adds or replaces after start", async () => {
    translator = new DomTranslator(document.body, DICT);
    translator.start();
    const h = document.createElement("h3");
    h.textContent = "Learn more";
    document.body.appendChild(h);
    await flush();
    expect(h.textContent).toBe("और जानें");

    h.firstChild!.nodeValue = "Market cap"; // React updating the text in place
    await flush();
    expect(h.textContent).toBe("बाज़ार पूंजीकरण");
  });
});

describe("the shipped Hindi dictionary", () => {
  it("keeps every number placeholder and has no empty entries", async () => {
    const { default: hi } = await import("@/i18n/hi.json");
    const marks = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    for (const [en, value] of Object.entries(hi as Record<string, string>)) {
      expect(value.trim(), en).not.toBe("");
      expect(marks(value), en).toBe(marks(en));
    }
  });
});
