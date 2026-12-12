import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Term, SectionExplainer } from "@/components/ui/term";
import { getTerm } from "@/lib/glossary";

const wrap = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("<Term>", () => {
  it("opens the definition on focus and links to the glossary", () => {
    wrap(<Term id="pe">P/E</Term>);
    const trigger = screen.getByRole("button", { name: "P/E" });
    expect(screen.queryByRole("note")).toBeNull();
    fireEvent.focus(trigger);
    expect(screen.getByRole("note").textContent).toContain(getTerm("pe")!.short);
    expect(screen.getByRole("link", { name: "Learn more" }).getAttribute("href")).toBe("/learn/glossary#pe");
  });

  it("opens on click (tap) and closes on Escape", () => {
    wrap(<Term id="eps">EPS</Term>);
    fireEvent.click(screen.getByRole("button", { name: "EPS" }));
    expect(screen.getByRole("note")).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("moves focus to the Learn more link on Enter, so keyboard users can reach it", async () => {
    wrap(<Term id="pe">P/E</Term>);
    const trigger = screen.getByRole("button", { name: "P/E" });
    trigger.focus();
    fireEvent.focus(trigger);
    fireEvent.keyDown(trigger, { key: "Enter" });
    const link = screen.getByRole("link", { name: "Learn more" });
    await waitFor(() => expect(document.activeElement).toBe(link));
    expect(screen.getByRole("note")).toBeTruthy();
  });

  it("describes the trigger for assistive tech", () => {
    wrap(<Term id="pe">P/E</Term>);
    const trigger = screen.getByRole("button", { name: "P/E" });
    const described = document.getElementById(trigger.getAttribute("aria-describedby")!);
    expect(described?.textContent).toBe(getTerm("pe")!.short);
  });

  it("renders only its children for an unknown id", () => {
    const { container } = wrap(<p><Term id="no-such-term">jargon</Term></p>);
    expect(container.innerHTML).toBe("<p>jargon</p>");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("<SectionExplainer>", () => {
  it("prefixes the sentence", () => {
    wrap(<SectionExplainer>Prices of the day.</SectionExplainer>);
    expect(screen.getByText(/What this shows:/)).toBeTruthy();
    expect(screen.getByText(/Prices of the day\./)).toBeTruthy();
  });
});
