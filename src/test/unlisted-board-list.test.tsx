import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BoardAndManagement } from "@/components/unlisted/ProfileSections";
import { splitLeadIn } from "@/components/unlisted/unlisted-text";
import { tidySectionCell } from "@/lib/ipo";
import type { Profile } from "../../supabase/functions/_shared/unlisted-profile";

const profile = {
  board: [
    { name: "Mr. Ashish Bahuguna", role: "Chairman and Public Interest Director" },
    { name: "Mr. B. Venugopal", role: "" },
  ],
  management: [{ name: "Mr. Arun Raste", role: "Managing Director & Chief Executive Officer" }],
} as unknown as Profile;

describe("board and management list", () => {
  it("puts each role on its own line under the name, so a long role never crushes the name", () => {
    render(<BoardAndManagement profile={profile} />);
    const name = screen.getByText("Mr. Ashish Bahuguna");
    const role = screen.getByText("Chairman and Public Interest Director");
    expect(name.tagName).toBe("P");
    expect(role.tagName).toBe("P");
    expect(name.nextElementSibling).toBe(role);
    expect(role.className).not.toMatch(/shrink-0/);
    expect(name.closest("li")?.className).not.toMatch(/\bflex\b/);
  });

  it("leaves out an empty role instead of rendering a blank line", () => {
    render(<BoardAndManagement profile={profile} />);
    expect(screen.getByText("Mr. B. Venugopal").nextElementSibling).toBeNull();
  });
});

describe("strengths and risks lead-ins", () => {
  it("bolds a short heading glued to its point and restores the space", () => {
    expect(splitLeadIn("Strong Brand and Reputation:With ₹79,393 Crores AUM")).toEqual({ lead: "Strong Brand and Reputation", text: "With ₹79,393 Crores AUM" });
    expect(splitLeadIn("Concentration Risk:A large share of AUM comes from HNI")).toEqual({ lead: "Concentration Risk", text: "A large share of AUM comes from HNI" });
  });

  it("leaves a plain sentence alone but fixes run-together sentences", () => {
    expect(splitLeadIn("Revenue grew 20% in FY25.")).toEqual({ lead: null, text: "Revenue grew 20% in FY25." });
    expect(splitLeadIn("hospital businesses.Increased customer retention").text).toBe("hospital businesses. Increased customer retention");
  });

  it("does not treat a long clause before a colon as a heading", () => {
    expect(splitLeadIn("The company faces competition from many large and small players in every one of its markets: Amazon").lead).toBeNull();
  });
});

describe("IPO issue text", () => {
  it("puts the space back in Pvt.Ltd and Pte.Ltd", () => {
    expect(tidySectionCell("Check on Bigshare Services Pvt.Ltd.")).toBe("Check on Bigshare Services Pvt. Ltd.");
    expect(tidySectionCell("The Rise Fund III SF Pte.Ltd.")).toBe("The Rise Fund III SF Pte. Ltd.");
  });
});
