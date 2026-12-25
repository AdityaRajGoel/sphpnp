import { trackCustomEvent } from "@/hooks/usePageTracking";

/**
 * Counts the taps that turn a reader into an enquiry: a call, a WhatsApp message, an email or
 * a move to account opening. Until December 2026 only page views were recorded, so nobody
 * could say which pages brought enquiries. One listener covers every such link on the site.
 * Only the kind of contact and the page are kept: no number, name or message.
 */
export interface Lead {
  event: "lead_call" | "lead_whatsapp" | "lead_email" | "lead_open_account";
  detail: Record<string, string>;
}

type Send = (event: string, detail: Record<string, string>) => void;

export function leadFromLink(link: HTMLAnchorElement): Lead | null {
  const href = link.getAttribute("href") ?? "";
  if (href.startsWith("tel:")) return { event: "lead_call", detail: {} };
  if (href.startsWith("mailto:")) return { event: "lead_email", detail: {} };
  if (/^https:\/\/(?:wa\.me|api\.whatsapp\.com)\//.test(href)) {
    const side = /to(?:\s|%20|\+)(buy|sell)\b/i.exec(href)?.[1]?.toLowerCase();
    return { event: "lead_whatsapp", detail: side ? { side } : {} };
  }
  if (/^\/open-account(?:[?#]|$)/.test(href) && window.location.pathname !== "/open-account") return { event: "lead_open_account", detail: {} };
  return null;
}

/** The site's own log always; Google Analytics as its consent mode allows. */
function sendLead(event: string, detail: Record<string, string>): void {
  trackCustomEvent(event, detail);
  window.gtag?.("event", event, detail);
}

export function installLeadTracking(send: Send = sendLead): () => void {
  const onClick = (e: MouseEvent) => {
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    const lead = link && leadFromLink(link);
    if (lead) send(lead.event, lead.detail);
  };
  // Capture: a handler that stops the event further down must not hide the tap.
  document.addEventListener("click", onClick, { capture: true });
  return () => document.removeEventListener("click", onClick, { capture: true });
}
