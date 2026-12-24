import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SectionHeader from "@/components/ui/section-header";

describe("SectionHeader", () => {
  it("keeps the section heading size when compact, so every section on a stock page has the same one", () => {
    render(<SectionHeader compact title="About the company" />);
    expect(screen.getByRole("heading", { name: "About the company" }).className).toContain("text-h3");
  });
});
