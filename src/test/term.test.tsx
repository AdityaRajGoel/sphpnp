import { describe, it, expect, vi, afterEach } from "vitest";
import { act } from "@testing-library/react";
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

  describe("on mouse hover", () => {
    afterEach(() => vi.useRealTimers());
    // jsdom has no PointerEvent: React derives enter/leave from pointerover/pointerout, which
    // must carry pointerType "mouse" for the component to treat them as a hover.
    const hover = (el: Element, type: "pointerEnter" | "pointerLeave") => {
      const event = new MouseEvent(type === "pointerEnter" ? "pointerover" : "pointerout", { bubbles: true, relatedTarget: document.body });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      fireEvent(el, event);
    };

    it("does not open when the pointer only passes over it", () => {
      vi.useFakeTimers();
      wrap(<Term id="pe">P/E</Term>);
      const trigger = screen.getByRole("button", { name: "P/E" });
      hover(trigger, "pointerEnter");
      act(() => vi.advanceTimersByTime(150));
      expect(screen.queryByRole("note")).toBeNull();
      hover(trigger, "pointerLeave");
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.queryByRole("note")).toBeNull();
    });

    it("opens once the pointer rests on it", () => {
      vi.useFakeTimers();
      wrap(<Term id="pe">P/E</Term>);
      hover(screen.getByRole("button", { name: "P/E" }), "pointerEnter");
      expect(screen.queryByRole("note")).toBeNull();
      act(() => vi.advanceTimersByTime(400));
      expect(screen.getByRole("note")).toBeTruthy();
    });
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
