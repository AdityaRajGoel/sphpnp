import { afterEach, describe, expect, it, vi } from "vitest";

// Loaded by glob so the app's type check does not follow it into the Deno-only npm: imports.
const [load] = Object.values(import.meta.glob("../../supabase/functions/sync-world/monthly.ts"));
const syncMonthly = async (db: never, observation: never) =>
  ((await load()) as { syncMonthly: (d: never, o: never) => Promise<{ written: number; failed: string[]; blocked: boolean }> }).syncMonthly(db, observation);

type Row = { series: string; source: string; change_pct: number | null; fetched_at: string };
const head = "DATAFLOW,REF_AREA,MEASURE,METHODOLOGY,TIME_PERIOD,OBS_VALUE";
const answer = (measure: string, period = "2026-11") => new Response([head, `X,USA,${measure},N,${period},4`].join("\n"));
const written: Row[] = [];
const db = { from: () => ({ upsert: (rows: Row[]) => { written.push(...rows); return Promise.resolve({ error: null }); } }) } as never;
const observation = { recordWrite: vi.fn(), recordFailure: vi.fn() } as never;

afterEach(() => { vi.unstubAllGlobals(); written.length = 0; });

describe("the monthly step", () => {
  it("stores each dataset on its own, so one failing costs the others nothing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("DF_IALFS")) return new Response("no", { status: 500 });
      if (url.includes("DF_CLI")) return answer("LI");
      if (url.includes("HOUSE")) return answer("HPI", "2026-Q3");
      if (url.includes("COICOP2018")) throw new Error("timed out");
      return answer("CPI");
    }));
    const outcome = await syncMonthly(db, observation);
    expect(written.map((r) => r.series).sort()).toEqual(["OECDCLI:USA", "OECDCPI:USA", "OECDHPI:USA"]);
    expect(written.every((r) => r.source === "oecd" && r.fetched_at && "change_pct" in r)).toBe(true);
    expect(outcome).toMatchObject({ written: 3, blocked: false });
    expect(outcome.failed).toEqual(["OECD inflation (2018 basket)", "OECD unemployment"]);
  });
  it("is blocked when nothing answers", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 500 })));
    expect(await syncMonthly(db, observation)).toMatchObject({ written: 0, blocked: true });
  });
});
