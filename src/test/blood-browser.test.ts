import { describe, expect, it } from "vitest";
import { answersIn, fetchScript } from "../../scripts/lib/blood-browser.mts";

const PATHS = ["/watch?culture=en", "/spot"];

describe("reading JSON through Blood Browser", () => {
  it("unwraps the JSON text that eval prints", () => {
    const answers = answersIn(JSON.stringify(JSON.stringify({ "/watch?culture=en": { rows: [1, 2] }, "/spot": null })));
    expect(answers.get("/watch?culture=en")).toEqual({ rows: [1, 2] });
    expect(answers.get("/spot")).toBeNull();
  });

  it("refuses an answer that is not the script's own", () => {
    expect(() => answersIn("null")).toThrow("no answers");
    expect(() => answersIn("<html>blocked</html>")).toThrow();
  });

  it("asks for every path in turn and keeps going when one fails", async () => {
    const asked: string[] = [];
    const fetch = (path: string) => {
      asked.push(path);
      return path === "/spot" ? Promise.reject(new Error("cut off")) : Promise.resolve({ ok: true, json: () => Promise.resolve({ path }) });
    };
    const printed = await (new Function("fetch", `return ${fetchScript(PATHS, { Accept: "x" })}`) as (f: typeof fetch) => Promise<string>)(fetch);
    expect(asked).toEqual(PATHS);
    expect(JSON.parse(printed)).toEqual({ "/watch?culture=en": { path: "/watch?culture=en" }, "/spot": null });
  });
});
