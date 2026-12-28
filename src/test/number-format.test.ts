import { describe, expect, it } from "vitest";
import { execSync } from "node:child_process";
import { plainNumber, signedNumber, signedPercent, thousandsTick, withMinus } from "@/lib/format-market";
import { shareCount } from "@/lib/market-data";

describe("how a change reads", () => {
  it("uses a real minus sign, and no sign for a change that rounds to nothing", () => {
    expect([12.345, -5.432, 0, -0.001, 0.004].map((v) => signedPercent(v))).toEqual(["+12.35%", "−5.43%", "0.00%", "0.00%", "0.00%"]);
  });
  it("groups thousands and takes the number of decimals", () => {
    expect([signedPercent(1234.5, 1), signedPercent(-4.44, 1), signedPercent(8, 0)]).toEqual(["+1,234.5%", "−4.4%", "+8%"]);
  });
  it("shows a dash where there is no figure", () => {
    expect([null, undefined, Number.NaN].map((v) => signedPercent(v))).toEqual(["—", "—", "—"]);
  });
  it("carries a unit, and signs a plain figure only below zero", () => {
    expect([signedNumber(-0.9, 1, "σ"), signedNumber(26.38, 2, " pts"), signedNumber(-1500, 0)]).toEqual(["−0.9σ", "+26.38 pts", "−1,500"]);
    expect([plainNumber(-4.4, 1, "%"), plainNumber(4.4, 1, "%"), plainNumber(-0.04, 1, "%")]).toEqual(["−4.4%", "4.4%", "0.0%"]);
  });
  it("is the only way a page writes a signed percentage", () => {
    const copies = execSync(`grep -rnE '\\? "\\+" : ""\\}\\$?\\{[^}]*toFixed\\([a-z0-9]+\\)\\}%' src --include='*.ts' --include='*.tsx' || true`, { encoding: "utf8" })
      .split("\n").filter((l) => l && !/src\/test\/|seo-title\.ts/.test(l));
    expect(copies).toEqual([]);
  });
});

describe("figures below zero that are not changes", () => {
  it("writes an axis in thousands with a real minus sign", () => {
    expect([15000, -8500, 0].map(thousandsTick)).toEqual(["15K", "−8.5K", "0K"]);
  });
  it("mends a hyphen only where it stands for a minus", () => {
    expect(["-17.58%", "-₹2", "16-18 Dec", "- Anchor", "-"].map(withMinus)).toEqual(["−17.58%", "−₹2", "16-18 Dec", "- Anchor", "-"]);
  });
});

describe("how many shares", () => {
  it("counts in crore, lakh or plain numbers, never in thousands of lakh", () => {
    expect([1_272_320_000, 39_490_000, 250_000, 8_550, null].map(shareCount)).toEqual(["127.23 Cr", "3.95 Cr", "2.5 L", "8,550", "—"]);
  });
});
