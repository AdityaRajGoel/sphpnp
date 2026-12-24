import { describe, expect, it } from "vitest";
import { aboutPageUrl, investorPageUrl, siteAbout } from "../../supabase/functions/_shared/unlisted-site-about";
import { buildWebProfile } from "../../supabase/functions/_shared/unlisted-web";
import { mergeProfiles } from "../../supabase/functions/_shared/unlisted-profile";

const JV = "Axles India is a joint venture of TSF Investments Limited &amp; Wheels India. It makes axle housings for light, medium and heavy commercial vehicles.";

describe("aboutPageUrl", () => {
  it("finds the company's about page and skips other sites, files and look-alikes", () => {
    const html = `<a href="https://other.in/about-us">About us</a><a href="/careers/about-us">About us</a><a href="/about-us.pdf">About us</a><a class="x" href="/company/about-us"><span>About Us</span></a>`;
    expect(aboutPageUrl(html, "https://www.acme.in/")).toBe("https://www.acme.in/company/about-us");
    expect(aboutPageUrl(`<a href="/corp/overview">Company Profile</a>`, "https://acme.in/")).toBe("https://acme.in/corp/overview");
    expect(aboutPageUrl(`<a href="http://acme.in/about-us">About</a><a href="javascript:void(0)">About us</a>`, "https://acme.in/")).toBeNull();
  });
});

describe("investorPageUrl", () => {
  const base = "https://www.acme.in/";
  it("prefers the annual reports page over the investor page", () => {
    expect(investorPageUrl(`<a href="/investors">Investors</a><a href="./annual-reports.html">Annual Reports</a>`, base)).toBe("https://www.acme.in/annual-reports.html");
    expect(investorPageUrl(`<a href="https://investor-relations.acme.in/">Investor Relations (opens in a new tab)</a>`, base)).toBe("https://investor-relations.acme.in/");
    expect(investorPageUrl(`<a href="/info">Investor’s Information</a>`, base)).toBe("https://www.acme.in/info");
  });
  it("skips one year's PDF, client help pages, script links and other sites", () => {
    const html = `<a href="/ar-2025.pdf">Annual Report 2025</a><a href="/investor-grievances">Investors</a><a href="javascript:;">Investors</a><a href="https://other.in/investors">Investor Relations</a><a href="/x">Investor Login</a>`;
    expect(investorPageUrl(html, base)).toBeNull();
  });
});

describe("siteAbout", () => {
  it("takes paragraphs that say what the company is, decoded, with page furniture left out", () => {
    const html = `<nav><p>${JV}</p></nav><p>Too short.</p><p>${JV}</p><p>Our facilities are in Chennai and Cheyyar, and we manufacture more than two lakh axle housings a year there.</p>`;
    const out = siteAbout(html, ["Axles India"]);
    expect(out).toHaveLength(2);
    expect(out[0]).toContain("TSF Investments Limited & Wheels India");
  });
  it("matches initials however they are spaced", () => {
    expect(siteAbout("<p>AVT (A. V. Thomas Group) is a family owned, professionally managed group of companies with its headquarters in Chennai, India.</p>", ["A.V. Thomas"])).toHaveLength(1);
  });
  it("leaves out biographies, customer answers, mission statements, dated news and other companies", () => {
    const skip = [
      "Before taking over as Dy CEO of Acme in January 2025 he was working as Chief Operating Officer at Acme Limited since April 2021.",
      "Whether you need to book domestic flights for a weekend or a vacation abroad, Acme provides a smooth and convenient experience.",
      "Our mission at Acme is to be a leading provider of widgets, and we operate with the highest standards of integrity every day.",
      "December 16, 2026 Acme welcomed a total of 7 players into the squad that was held at Goa, and it is a strong team this year.",
      "Li-ion batteries from phones contain critical minerals such as cobalt, and recycling them is a growing business in India today.",
    ];
    expect(siteAbout(skip.map((p) => `<p>${p}</p>`).join(""), ["Acme"])).toEqual([]);
  });
  it("stops at three paragraphs and about 1,100 characters", () => {
    const long = Array.from({ length: 6 }, (_, i) => `<p>Acme plant ${i} was established in 19${70 + i}. ${"It manufactures widgets for railways and factories across India. ".repeat(6)}</p>`).join("");
    const out = siteAbout(long, ["Acme"]);
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out.join("").length).toBeLessThanOrEqual(1100);
  });
});

describe("site_about in a profile", () => {
  it("survives merging, and is enough on its own for a profile", () => {
    const about = { paragraphs: ["Acme makes widgets."], url: "https://acme.in/about" };
    const profile = buildWebProfile(null, null, "https://acme.in/", null, about);
    expect(profile?.site_about).toEqual(about);
    expect(mergeProfiles([profile!]).site_about).toEqual(about);
    expect(buildWebProfile(null, null, null, null, { paragraphs: [], url: "https://acme.in/" })).toBeNull();
  });
});
