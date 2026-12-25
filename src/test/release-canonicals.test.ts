import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { renderRenamedStockPage } from "../../scripts/lib/renamed-stocks.mjs";

/** The check that decides whether a finished build may go live, run on a small build made here. */
const CHECK = path.resolve("infra/vps/jobs/check-canonicals.sh");
const page = (url: string) => `<!doctype html><html><head>\n<link rel="canonical" href="https://www.sphpnp.com${url}">\n</head><body></body></html>`;

function check(files: Record<string, string>) {
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), "release-"));
  for (const [name, html] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dist, name)), { recursive: true });
    fs.writeFileSync(path.join(dist, name), html);
  }
  const run = spawnSync("bash", [CHECK, dist], { encoding: "utf8" });
  fs.rmSync(dist, { recursive: true, force: true });
  return { passed: run.status === 0, message: run.stderr };
}

describe("release check: every page names its own address", () => {
  it("passes a normal build, with encoded symbols and pages that need no address", () => {
    expect(check({
      "index.html": page("/"), "stock/TCS.html": page("/stock/TCS"), "stock/M&M.html": page("/stock/M%26M"), "404.html": "<head></head>",
    })).toEqual({ passed: true, message: "" });
  });

  it("refuses a page that points at another one, or at nothing", () => {
    const wrong = check({ "index.html": page("/"), "stock/TCS.html": page("/"), "about.html": "<head></head>" });
    expect(wrong.passed).toBe(false);
    expect(wrong.message).toContain("canonical mismatch: /stock/TCS -> https://www.sphpnp.com/");
    expect(wrong.message).toContain("canonical mismatch: /about -> <none>");
  });

  it("passes a renamed stock's forwarding page when the new page is in the build", () => {
    expect(check({ "stock/SINGLON.html": page("/stock/SINGLON"), "stock/SURANI.html": renderRenamedStockPage("SURANI", "SINGLON") }).passed).toBe(true);
    expect(check({ "stock/A&B.html": page("/stock/A%26B"), "stock/OLD.html": renderRenamedStockPage("OLD", "A&B") }).passed).toBe(true);
  });

  it("refuses a forwarding page that leads nowhere, or names a different page than it forwards to", () => {
    expect(check({ "stock/SURANI.html": renderRenamedStockPage("SURANI", "SINGLON") }).passed).toBe(false);
    const split = renderRenamedStockPage("SURANI", "SINGLON").replace('url=/stock/SINGLON', 'url=/stock/TCS');
    expect(check({ "stock/SINGLON.html": page("/stock/SINGLON"), "stock/TCS.html": page("/stock/TCS"), "stock/SURANI.html": split }).passed).toBe(false);
  });
});
