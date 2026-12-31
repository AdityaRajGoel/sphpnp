import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PolicyRates from "@/components/world/PolicyRates";
import { policyPercent, policyRates, withRbi } from "@/lib/policy-rates";
import { parsePolicyRates, unzipPolicyRates } from "../../supabase/functions/_shared/policy-rates";

vi.mock("@/integrations/supabase/client", () => {
  const query = { select: () => query, eq: () => query, in: () => query, or: () => query, order: () => query, range: async () => ({ data: [], error: null }) };
  return { supabase: { from: () => query } };
});

// Every series of the real download, with the columns from November 2025.
const csv = readFileSync("src/test/fixtures/bis-policy-rates.csv", "utf8");

/** A zip of one deflated file, as far as the reader looks. */
function zip(text: string): Uint8Array {
  const raw = Buffer.from(text);
  const data = deflateRawSync(raw);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(raw.length, 24);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt32LE(30 + data.length, 16);
  return new Uint8Array(Buffer.concat([local, data, central, end]));
}

describe("parsePolicyRates", () => {
  const rows = parsePolicyRates(csv);
  const of = (series: string) => rows.filter((r) => r.series === series);

  it("keeps the current series, the euro area among them, and drops the stopped ones", () => {
    expect(new Set(rows.map((r) => r.series.split(":")[1])).size).toBe(38);
    expect(of("BISPOL:EMU").at(-1)).toEqual({ series: "BISPOL:EMU", period: "2026-11-01", value: 2.5 });
    expect(rows.some((r) => /:(ARG|HRV|DEU|FRA)$/.test(r.series))).toBe(false);
    expect(rows.every((r) => Number.isFinite(r.value))).toBe(true);
  });

  it("has India's newer daily rate beside the older monthly one", () => {
    expect(of("BISPOL:IND").at(-1)).toMatchObject({ period: "2026-09-01", value: 5.25 });
    expect(of("BISPOLD:IND").at(-1)).toMatchObject({ period: "2026-10-19", value: 5.5 });
  });

  it("refuses a file with too few countries", () => {
    expect(() => parsePolicyRates(csv.split("\n").slice(0, 6).join("\n"))).toThrow(/current policy rates/);
    expect(() => parsePolicyRates("a,b\n1,2\n")).toThrow(/other columns/);
  });
});

describe("unzipPolicyRates", () => {
  it("reads a real zip and refuses one past the size limit", async () => {
    expect(await unzipPolicyRates(zip("FREQ,REF_AREA\n"))).toBe("FREQ,REF_AREA\n");
    await expect(unzipPolicyRates(new Uint8Array(3_000_001))).rejects.toThrow(/too large/);
  });
});

describe("policyRates", () => {
  const point = (series: string, period: string, value: number) => ({ series, period, value });

  it("finds the last change and its size, the rate a year before and the highest", () => {
    const [row] = policyRates([
      point("BISPOL:USA", "2025-12-01", 4.375), point("BISPOL:USA", "2026-11-01", 3.875),
      point("BISPOLD:USA", "2026-12-09", 3.875), point("BISPOLD:USA", "2026-12-10", 4.125), point("BISPOLD:USA", "2026-12-21", 4.125),
    ]);
    expect(row).toMatchObject({ rate: 4.125, date: "2026-12-21", changed: { date: "2026-12-10", size: 0.25 }, yearAgo: 4.375, high: 4.375 });
  });

  it("leaves out what is not held, and a country that stopped", () => {
    const rows = policyRates([point("BISPOLD:CHE", "2026-12-21", 0), point("BISPOLD:ARG", "2025-07-10", 29)]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ code: "CHE", rate: 0, changed: null, yearAgo: null });
    expect(policyRates([])).toEqual([]);
  });
});

describe("withRbi", () => {
  const point = (series: string, period: string, value: number) => ({ series, period, value });
  const bis = [point("BISPOL:IND", "2025-12-01", 5.25), point("BISPOLD:IND", "2026-10-19", 5.5), point("BISPOLD:USA", "2026-12-21", 4.125), point("BISPOLD:MAR", "2026-08-31", 2.25)];
  const rbi = [{ effective_date: "2008-07-30", repo_rate: 9 }, { effective_date: "2026-10-07", repo_rate: 5.5 }, { effective_date: "2026-12-04", repo_rate: 6 }];
  it("shows India's own newest rate, not the BIS's older one", () => {
    const india = policyRates(withRbi(bis, rbi)).find((r) => r.code === "IND")!;
    expect(india).toMatchObject({ rate: 6, date: "2026-12-04", changed: { date: "2026-12-04", size: 0.5 }, yearAgo: 5.25, high: 6 });
  });
  it("leaves out a country whose figures stopped months ago, but never India", () => {
    expect(policyRates(withRbi(bis, [{ effective_date: "2026-08-05", repo_rate: 5.25 }])).map((r) => r.code)).toEqual(["IND", "USA"]);
  });
  it("shows nothing before the BIS rows are there", () => expect(withRbi([], rbi)).toEqual([]));
});

describe("PolicyRates", () => {
  it("renders nothing when there are no rows", () => {
    const { container } = render(<QueryClientProvider client={new QueryClient()}><PolicyRates /></QueryClientProvider>);
    expect(container.innerHTML).toBe("");
  });
});

describe("policyPercent", () => {
  it("shows the third decimal only where there is one", () => {
    expect([policyPercent(4.125), policyPercent(5.5), policyPercent(0), policyPercent(null)]).toEqual(["4.125%", "5.50%", "0.00%", "—"]);
  });
});
