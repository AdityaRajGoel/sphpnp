import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { ASK_AI_EVENT } from "./ask-ai-events";

// The panel (markdown renderer, Radix dialog, Supabase call) loads on first use, so the
// launcher is all the main bundle carries.
const loadPanel = () => import("./AssistantPanel");
const AssistantPanel = lazy(loadPanel);

/** Pages where an assistant would get in the way: sign-in, admin, the account flow. */
const HIDDEN = /^\/(auth|admin|reset-password|banner-manager|open-account)/;

const AskAI = () => {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // The phone tab bar's Ask AI button opens the same panel.
  useEffect(() => {
    const onOpen = () => { setMounted(true); setOpen(true); };
    window.addEventListener(ASK_AI_EVENT, onOpen);
    return () => window.removeEventListener(ASK_AI_EVENT, onOpen);
  }, []);

  if (HIDDEN.test(pathname)) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => { setMounted(true); setOpen(true); }}
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
          aria-label="Ask AI: open the research assistant"
          className="[html[data-menu-open]_&]:hidden fixed max-lg:hidden left-4 bottom-[calc(1rem+var(--consent-dock-height,0px))] z-40 inline-flex h-12 items-center justify-center gap-2 rounded-pill bg-primary max-sm:w-12 sm:px-4 text-sm font-semibold text-primary-foreground shadow-elev-2 transition-[transform,box-shadow] duration-fast ease-out hover:shadow-elev-3 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:bottom-6 md:left-6"
        >
          <Sparkles className="h-4 w-4" aria-hidden />
          {/* Phones and tablets open it from the tab bar instead (MobileTabBar). */}
          <span>Ask AI</span>
        </button>
      )}
      {mounted && (
        <Suspense fallback={null}>
          <AssistantPanel open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
};

export default AskAI;
