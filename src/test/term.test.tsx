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
    // jsdom has no PointerEvent: React derives enter/leave from pointerover/pointerout and
    // move from pointermove; each must carry pointerType "mouse" and a screen position.
    let x = 100;
    const pointer = (el: Element, type: "pointerover" | "pointerout" | "pointermove", step = 4) => {
      if (type === "pointermove") x += step;
      const event = new MouseEvent(type, { bubbles: true, relatedTarget: document.body, clientX: x, clientY: 50 });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      fireEvent(el, event);
    };
    const setup = () => {
      vi.useFakeTimers();
      wrap(<Term id="pe">P/E</Term>);
      return screen.getByRole("button", { name: "P/E" });
    };

    it("does not open while the pointer keeps moving across it, however slowly", () => {
      const trigger = setup();
      pointer(trigger, "pointerover");
      for (let i = 0; i < 6; i++) {
        pointer(trigger, "pointermove");
        act(() => vi.advanceTimersByTime(150));
      }
      expect(screen.queryByRole("note")).toBeNull();
      pointer(trigger, "pointerout");
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.queryByRole("note")).toBeNull();
    });

    it("opens once the moving pointer stops on it", () => {
      const trigger = setup();
      pointer(trigger, "pointerover");
      pointer(trigger, "pointermove");
      act(() => vi.advanceTimersByTime(200));
      expect(screen.queryByRole("note")).toBeNull();
      act(() => vi.advanceTimersByTime(250));
      expect(screen.getByRole("note")).toBeTruthy();
    });

    it("does not open when the page scrolls under a still pointer", () => {
      const trigger = setup();
      fireEvent.scroll(window);
      pointer(trigger, "pointerover");
      pointer(trigger, "pointermove"); // the pointer was here before the page moved
      pointer(trigger, "pointermove", 0); // the browser's own move after a scroll: same position
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.queryByRole("note")).toBeNull();
    });

    it("ignores a move that comes straight after a scroll", () => {
      const trigger = setup();
      pointer(trigger, "pointerover");
      fireEvent.scroll(window);
      pointer(trigger, "pointermove");
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.queryByRole("note")).toBeNull();
    });
  });

  describe("on click", () => {
    afterEach(() => vi.useRealTimers());

    it("stays open when the press that focused it ends in a click", () => {
      // A mouse press focuses the button before the click lands. Focus used to open the
      // definition and the click then toggled it shut, so it only flashed.
      wrap(<Term id="pe">P/E</Term>);
      const trigger = screen.getByRole("button", { name: "P/E" });
      fireEvent.pointerDown(trigger);
      fireEvent.focus(trigger);
      fireEvent.click(trigger);
      expect(screen.getByRole("note")).toBeTruthy();
    });

    it("closes on a second click", () => {
      wrap(<Term id="pe">P/E</Term>);
      const trigger = screen.getByRole("button", { name: "P/E" });
      fireEvent.click(trigger);
      expect(screen.getByRole("note")).toBeTruthy();
      fireEvent.click(trigger);
      expect(screen.queryByRole("note")).toBeNull();
    });

    it("keeps a definition opened by hover open when it is then clicked", () => {
      vi.useFakeTimers();
      wrap(<Term id="pe">P/E</Term>);
      const trigger = screen.getByRole("button", { name: "P/E" });
      const move = (type: "pointerover" | "pointermove", x: number) => {
        const event = new MouseEvent(type, { bubbles: true, relatedTarget: document.body, clientX: x, clientY: 50 });
        Object.defineProperty(event, "pointerType", { value: "mouse" });
        fireEvent(trigger, event);
      };
      // Let any scroll from an earlier test fall out of the quiet window; use a fresh position.
      act(() => vi.advanceTimersByTime(1000));
      move("pointerover", 300);
      move("pointermove", 310);
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByRole("note")).toBeTruthy();
      fireEvent.click(trigger);
      expect(screen.getByRole("note")).toBeTruthy();
      // Pinned by the click, it no longer closes when the pointer leaves.
      const out = new MouseEvent("pointerout", { bubbles: true, relatedTarget: document.body });
      Object.defineProperty(out, "pointerType", { value: "mouse" });
      fireEvent(trigger, out);
      act(() => vi.advanceTimersByTime(1000));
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
