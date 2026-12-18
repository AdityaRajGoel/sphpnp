import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { type Lang, DEFAULT_LANG, LANGUAGES, translations, HTML_LANG, LANG_STORAGE_KEY } from "./config";
import { DomTranslator } from "./dom-translate";
import { loadHindi } from "./hindi";

type LanguageContextValue = {
  lang: Lang;
  /** The Hindi dictionary could not be downloaded (offline or blocked): pages stay in English. */
  translationFailed: boolean;
  setLang: (lang: Lang) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = LANG_STORAGE_KEY;
const isLang = (v: string | null): v is Lang => !!v && LANGUAGES.some((l) => l.code === v);

const readInitialLang = (): Lang => {
  if (typeof window === "undefined") return DEFAULT_LANG;
  // Storage throws with site data blocked; this runs at the app's root, so unguarded it blanked the whole site.
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isLang(stored) ? stored : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
};

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[lang];
  }, [lang]);

  // Most copy is plain JSX, not t() keys: in Hindi the page text is swapped from a dictionary.
  // Turning it off restores the English in place, with no reload.
  const [translationFailed, setTranslationFailed] = useState(false);
  useEffect(() => {
    if (lang !== "hi") return;
    let translator: DomTranslator | null = null;
    let cancelled = false;
    loadHindi()
      .then((dict) => {
        if (cancelled) return;
        translator = new DomTranslator(document.documentElement, dict);
        translator.start();
        setTranslationFailed(false);
      })
      .catch(() => { if (!cancelled) setTranslationFailed(true); });
    return () => {
      cancelled = true;
      translator?.stop();
    };
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage may be unavailable (private mode) - non-fatal */
    }
  }, []);

  const t = useCallback(
    (key: string) => translations[lang][key] ?? translations[DEFAULT_LANG][key] ?? key,
    [lang],
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, translationFailed }}>{children}</LanguageContext.Provider>
  );
}

export function useT(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  // Fallback so components render even if used outside the provider (e.g. isolated tests).
  if (!ctx) {
    return { lang: DEFAULT_LANG, translationFailed: false, setLang: () => {}, t: (k) => translations[DEFAULT_LANG][k] ?? k };
  }
  return ctx;
}
