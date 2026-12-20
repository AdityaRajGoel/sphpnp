import { describe, it, expect } from "vitest";
import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  DAILY_CAP_CODE, DEFAULT_AI_DAILY_CAP, aiDailyCap, aiDayBucket, dailyCapBody, secondsUntilIstMidnight,
} from "../../supabase/functions/_shared/ai-daily-cap";
import { isDailyCapError } from "@/lib/ai-limit";

describe("aiDailyCap", () => {
  it("reads a positive whole number from AI_DAILY_CAP", () => {
    expect(aiDailyCap("250")).toBe(250);
    expect(aiDailyCap(" 40 ")).toBe(40);
  });

  it("falls back to the default for anything else, so a typo never means no cap or zero reports", () => {
    for (const raw of [undefined, "", "0", "-5", "abc", "1.5", "1e9x"]) expect(aiDailyCap(raw)).toBe(DEFAULT_AI_DAILY_CAP);
  });
});

describe("aiDayBucket", () => {
  it("counts by the Indian calendar day, rolling over at midnight IST", () => {
    expect(aiDayBucket(new Date("2026-12-20T18:29:59Z"))).toBe("ai:day:2026-12-20"); // 23:59:59 IST
    expect(aiDayBucket(new Date("2026-12-20T18:30:00Z"))).toBe("ai:day:2026-12-21"); // 00:00 IST
    expect(aiDayBucket(new Date("2026-12-20T02:00:00Z"))).toBe("ai:day:2026-12-20"); // 07:30 IST
  });
});

describe("secondsUntilIstMidnight", () => {
  it("is the wait a visitor is told, never zero", () => {
    expect(secondsUntilIstMidnight(new Date("2026-12-20T18:29:00Z"))).toBe(60);
    expect(secondsUntilIstMidnight(new Date("2026-12-20T18:30:00Z"))).toBe(86_400);
    expect(secondsUntilIstMidnight(new Date("2026-12-20T18:29:59.500Z"))).toBe(1);
  });
});

describe("isDailyCapError", () => {
  const httpError = (status: number, body: unknown) =>
    new FunctionsHttpError(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

  it("recognises the server's daily-cap answer", async () => {
    expect(await isDailyCapError(httpError(429, dailyCapBody()))).toBe(true);
    expect(dailyCapBody()).toMatchObject({ success: false, code: DAILY_CAP_CODE });
  });

  it("leaves every other failure to the usual try-again message", async () => {
    expect(await isDailyCapError(httpError(429, { success: false, error: "Rate limit exceeded." }))).toBe(false);
    expect(await isDailyCapError(httpError(500, dailyCapBody()))).toBe(false);
    expect(await isDailyCapError(new FunctionsHttpError(new Response("not json", { status: 429 })))).toBe(false);
    expect(await isDailyCapError(new Error("network"))).toBe(false);
    expect(await isDailyCapError(null)).toBe(false);
  });
});
