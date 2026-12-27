import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useStackTable } from "@/hooks/use-stack-table";

describe("useStackTable", () => {
  it("labels each cell with its column's visible heading, not the screen-reader text", async () => {
    const table = document.createElement("table");
    table.innerHTML = `
      <thead><tr><th>Stock</th><th>NAV<span class="sr-only">Net asset value</span> (₹)</th></tr></thead>
      <tbody><tr><td>GOLDBEES</td><td>105.58</td></tr></tbody>`;
    const { result } = renderHook(() => useStackTable());
    result.current(table);
    const cells = table.tBodies[0].rows[0].cells;
    expect(cells[0].dataset.label).toBe("Stock");
    expect(cells[1].dataset.label).toBe("NAV (₹)");

    // Rows added later (sorting, paging) are labelled too.
    const row = table.tBodies[0].insertRow();
    row.innerHTML = "<td>SILVERBEES</td><td>148.93</td>";
    await new Promise((r) => setTimeout(r, 0));
    expect(row.cells[1].dataset.label).toBe("NAV (₹)");
    result.current(null);
  });

  it("follows a heading that is translated in place", async () => {
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Company</th><th>Market value</th></tr></thead><tbody><tr><td>Apple</td><td>₹1</td></tr></tbody>";
    const { result } = renderHook(() => useStackTable());
    result.current(table);
    table.tHead!.rows[0].cells[1].firstChild!.nodeValue = "बाज़ार मूल्य";
    await new Promise((r) => setTimeout(r, 0));
    expect(table.tBodies[0].rows[0].cells[1].dataset.label).toBe("बाज़ार मूल्य");
    result.current(null);
  });
});
