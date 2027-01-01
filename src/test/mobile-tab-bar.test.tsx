import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MobileTabBar from "@/components/mobile/MobileTabBar";

const current = (path: string) => {
  const { unmount } = render(<MemoryRouter initialEntries={[path]}><MobileTabBar /></MemoryRouter>);
  const names = screen.getAllByRole("link").filter((l) => l.getAttribute("aria-current") === "page").map((l) => l.textContent?.trim());
  unmount();
  return names;
};

describe("the phone's bottom bar", () => {
  it("marks one tab at most as the current one", () => {
    expect(current("/ipo-pipeline")).toEqual(["IPO"]);
    expect(current("/ipo-statistics")).toEqual(["IPO"]);
    expect(current("/ipo/some-company")).toEqual(["IPO"]);
    expect(current("/markets/industries")).toEqual(["Markets"]);
    expect(current("/economy/government")).toEqual(["Markets"]);
    expect(current("/")).toEqual(["Home"]);
    expect(current("/about")).toEqual([]);
  });
});
