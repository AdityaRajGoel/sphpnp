import { describe, expect, it } from "vitest";
import { moneyReports } from "@/lib/money-raised";

const row = (news_id: string, subject: string, published_at: string, summary: string | null = null, url = "https://www.bseindia.com/stockinfo/AnnPdfOpen.aspx?Pname=a.pdf") =>
  ({ news_id, subject, summary, attachment_url: url, published_at });

describe("moneyReports", () => {
  it("tells an agency's report from the company's own statement, newest first", () => {
    expect(moneyReports([
      row("1", "Statement Of Deviation & Variation", "2026-08-10T10:00:00Z"),
      row("2", "Announcement under Regulation 30 (LODR)-Monitoring Agency Report", "2026-11-14T10:00:00Z", "Monitoring Agency Report for the quarter ended September 30, 2026."),
    ]).map((r) => [r.kind, r.quarter])).toEqual([["agency", "30 Sept 2026"], ["company", null]]);
  });
  it("reads the quarter however the filing writes it", () => {
    const quarter = (summary: string) => moneyReports([row("1", "Monitoring Agency Report", "2026-12-04T10:00:00Z", summary)])[0].quarter;
    expect(quarter("Monitoring Agency Report as of 30.09.2026")).toBe("30 Sept 2026");
    expect(quarter("for the quarter ended on 30th September, 2026")).toBe("30 Sept 2026");
    expect(quarter("for the quarter ended June 30, 2026")).toBe("30 Jun 2026");
    // A letter's own date is not a quarter's end.
    expect(quarter("letter dated 14.11.2026")).toBeNull();
  });
  it("keeps one line for a report filed twice the same day", () => {
    expect(moneyReports([row("1", "Monitoring Agency Report", "2026-11-14T10:00:00Z"), row("2", "Monitoring Agency Report", "2026-11-14T11:00:00Z")])).toHaveLength(1);
  });
  it("leaves out other filings, and links that are not the exchange's", () => {
    expect(moneyReports([row("1", "Board Meeting Intimation", "2026-11-14T10:00:00Z"), row("2", "Variation in rights of shareholders", "2026-11-14T10:00:00Z")])).toEqual([]);
    expect(moneyReports([row("1", "Monitoring Agency Report", "2026-11-14T10:00:00Z", null, "https://example.com/x.pdf")])).toEqual([]);
  });
});
