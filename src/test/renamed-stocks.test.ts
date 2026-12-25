import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRenamedStockPage, writeRenamedStockPages } from "../../scripts/lib/renamed-stocks.mjs";

const answer = (body: unknown, ok = true) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })));
afterEach(() => vi.unstubAllGlobals());
const tempDist = () => fs.mkdtempSync(path.join(os.tmpdir(), "renamed-"));

describe("renamed stocks", () => {
  it("sends the old address to the new one, for readers and for Google", () => {
    const html = renderRenamedStockPage("ICICIPRULI", "ICICILIFE");
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/stock/ICICILIFE">');
    expect(html).toContain('<link rel="canonical" href="https://www.sphpnp.com/stock/ICICILIFE">');
    expect(html).not.toContain("noindex");
  });

  it("writes a page only when the new symbol has one and the old symbol does not", async () => {
    answer({ ICICIPRULI: "ICICILIFE", OLDCO: "NOPAGE", LIVE: "ICICILIFE", "bad/../x": "ICICILIFE" });
    const dist = tempDist();
    await expect(writeRenamedStockPages(dist, ["/stock/ICICILIFE", "/stock/LIVE"])).resolves.toBe(1);
    expect(fs.readdirSync(path.join(dist, "stock"))).toEqual(["ICICIPRULI.html"]);
  });

  it("does not stop the build when the list cannot be read", async () => {
    answer({}, false);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(writeRenamedStockPages(tempDist(), [])).resolves.toBe(0);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
