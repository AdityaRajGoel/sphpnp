import { describe, expect, it } from "vitest";
import { readJsonObject } from "../../supabase/functions/_shared/request-body";

const post = (body: string) => new Request("https://example.test/fn", { method: "POST", body });

describe("readJsonObject", () => {
  it("returns the object a caller sent", async () => {
    expect(await readJsonObject(post('{"symbol":"TCS"}'))).toEqual({ symbol: "TCS" });
  });

  // `null` is valid JSON, so `.catch()` never saw it and the handler crashed reading a field of it.
  it.each(["null", "[]", "7", '"text"', "true", "", "{not json"])("reads %j as an empty object", async (body) => {
    expect(await readJsonObject(post(body))).toEqual({});
  });
});
