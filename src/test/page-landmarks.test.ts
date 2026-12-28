import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");
/** Private pages, and forms that fill the screen on their own. */
const PRIVATE = ["AdminPage.tsx", "AuthPage.tsx", "ResetPasswordPage.tsx"];
/** A page, its shell, and the shell's shell. */
const DEPTH = 3;

const fileOf = (path: string): string | undefined => [`${path}.tsx`, join(path, "index.tsx")].map((p) => join(SRC, p)).find(existsSync);
const hasMain = (file: string, depth = DEPTH): boolean => {
  const source = readFileSync(file, "utf-8");
  if (/^\s*<main[\s>]/m.test(source)) return true;
  if (depth === 1) return false;
  return [...source.matchAll(/from "@\/(components\/[\w/-]+)"/g)].some(([, path]) => { const next = fileOf(path); return next !== undefined && hasMain(next, depth - 1); });
};

describe("page landmarks", () => {
  it("gives every public page a main area for screen readers to jump to", () => {
    const pages = readdirSync(join(SRC, "pages"), { recursive: true, encoding: "utf-8" }).filter((f) => f.endsWith("Page.tsx") && !PRIVATE.includes(f));
    expect(pages.length).toBeGreaterThan(60);
    expect(pages.filter((f) => !hasMain(join(SRC, "pages", f)))).toEqual([]);
  });
});
