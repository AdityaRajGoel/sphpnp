import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nameFilter, namesPrivateSource, requirePrivateSources } from "../../supabase/functions/_shared/private-sources";
import { parseProfileA } from "../../supabase/functions/_shared/unlisted-profile";
import fixtureA from "./fixtures/unlisted/profile-a.json";

const FUNCTIONS = "supabase/functions";

describe("requirePrivateSources", () => {
  it("reads both sources and drops trailing slashes from the company address", () => {
    const env: Record<string, string> = {
      UNLISTED_SOURCE_A_NAME: "A", UNLISTED_SOURCE_A_LIST_URL: "https://a.example/list/",
      UNLISTED_SOURCE_B_NAME: "B", UNLISTED_SOURCE_B_LIST_URL: "https://b.example/list/", UNLISTED_SOURCE_B_COMPANY_URL: "https://b.example/c/",
    };
    expect(requirePrivateSources((k) => env[k])).toEqual({
      a: { name: "A", listUrl: "https://a.example/list/", companyUrl: "https://a.example/list" },
      b: { name: "B", listUrl: "https://b.example/list/", companyUrl: "https://b.example/c" },
    });
  });

  it("throws naming every missing setting, blank ones included, and no value", () => {
    const env: Record<string, string> = { UNLISTED_SOURCE_A_NAME: "secret-name", UNLISTED_SOURCE_B_NAME: "  " };
    let message = "";
    try { requirePrivateSources((k) => env[k]); } catch (err) { message = (err as Error).message; }
    expect(message).toBe("Missing server settings: UNLISTED_SOURCE_A_LIST_URL, UNLISTED_SOURCE_B_NAME, UNLISTED_SOURCE_B_LIST_URL, UNLISTED_SOURCE_B_COMPANY_URL");
  });
});

describe("the filter on the services' names", () => {
  it("matches any case and spacing, and nothing when no name is set", () => {
    const filter = nameFilter(["ShareHub", undefined, "C++ Deals"])!;
    for (const t of ["on ShareHub today", "SHARE HUB", "sharehub.example", "c++ deals"]) expect(filter.test(t)).toBe(true);
    expect(filter.test("share a hubcap")).toBe(false);
    expect(nameFilter([undefined, " "])).toBeNull();
  });

  it("uses the configured names", () => {
    expect(namesPrivateSource("Buy it on Dealer A")).toBe(true);
    expect(namesPrivateSource("A well known dealer")).toBe(false);
  });

  it("drops a sentence naming a service from a company profile", () => {
    const d = structuredClone(fixtureA) as { company: Record<string, unknown> };
    d.company = { ...d.company, description: "A sports franchise. Buy it on DealerB today.", overview: "", whyInvest: "" };
    const chunk = JSON.stringify(`5:["$","$L1",null,{"initialStockDetails":${JSON.stringify(d)},"other":1}]`);
    const out = JSON.stringify(parseProfileA(`<script>self.__next_f.push([1,${chunk}])</script>`));
    expect(out).toContain("A sports franchise.");
    expect(out).not.toMatch(/dealer\s*b/i);
  });
});

it("every sync that stores unlisted text refuses to run without the settings", () => {
  const syncs = readdirSync(FUNCTIONS).filter((d) => d.startsWith("sync-unlisted-"));
  expect(syncs.length).toBeGreaterThanOrEqual(4);
  for (const d of syncs) expect(readFileSync(`${FUNCTIONS}/${d}/index.ts`, "utf8"), d).toMatch(/\brequirePrivateSources\(\)/);
});
