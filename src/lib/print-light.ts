/**
 * Prints on white. Browsers leave out backgrounds by default, so a page printed from the
 * dark theme came out as white text on white paper.
 */
export function printInLight(root: HTMLElement = document.documentElement, target: Window = window): void {
  let wasDark = false;
  target.addEventListener("beforeprint", () => {
    wasDark = root.classList.contains("dark");
    root.classList.remove("dark");
  });
  target.addEventListener("afterprint", () => {
    if (wasDark) root.classList.add("dark");
  });
}
