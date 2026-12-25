import { afterEach, describe, expect, it, vi } from "vitest";
import { installLeadTracking, leadFromLink } from "@/lib/lead-events";

const link = (href: string) => {
  const a = document.createElement("a");
  a.setAttribute("href", href);
  return a;
};

describe("leadFromLink", () => {
  it("names the kind of contact, never the number or the message", () => {
    expect(leadFromLink(link("tel:+919416400314"))).toEqual({ event: "lead_call", detail: {} });
    expect(leadFromLink(link("mailto:rajat@sphpnp.com"))).toEqual({ event: "lead_email", detail: {} });
    expect(leadFromLink(link("https://wa.me/919416400314?text=Hello"))).toEqual({ event: "lead_whatsapp", detail: {} });
  });

  it("says whether an unlisted enquiry was to buy or to sell", () => {
    const buy = link("https://wa.me/919416400314?text=" + encodeURIComponent("Hello, I would like to buy Zepto unlisted shares."));
    const sell = link("https://wa.me/919416400314?text=" + encodeURIComponent("Hello, I would like to sell my Zepto unlisted shares."));
    expect(leadFromLink(buy)?.detail).toEqual({ side: "buy" });
    expect(leadFromLink(sell)?.detail).toEqual({ side: "sell" });
  });

  it("counts a tap through to account opening, and ignores every other link", () => {
    expect(leadFromLink(link("/open-account"))).toEqual({ event: "lead_open_account", detail: {} });
    expect(leadFromLink(link("/stock/TCS"))).toBeNull();
    expect(leadFromLink(link("https://www.nseindia.com/"))).toBeNull();
  });
});

describe("installLeadTracking", () => {
  let stop: (() => void) | undefined;
  afterEach(() => { stop?.(); document.body.innerHTML = ""; });

  it("reports one event for a tap on anything inside the link", () => {
    const send = vi.fn();
    stop = installLeadTracking(send);
    const a = link("tel:+919416400314");
    a.innerHTML = "<span id='n'>Call</span>";
    a.addEventListener("click", (e) => e.preventDefault());
    document.body.append(a);
    document.getElementById("n")!.click();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("lead_call", {});
  });
});
