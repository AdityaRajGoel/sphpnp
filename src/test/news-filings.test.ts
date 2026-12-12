import { describe, expect, it } from "vitest";
import { allLikePatterns, categoriseAnnouncement, filterBySubject, isRoutine, likePatterns } from "@/lib/announcement-category";
import { announcementItems, calendarItems, countByKind, mergeTimeline, newsItems, resultItems, resultTitle } from "@/lib/news-filings";
import { dayHeading, istDay, istTime } from "@/lib/ist";

describe("categoriseAnnouncement", () => {
  it.each([
    ["Financial Result Updates", "results"],
    ["Results Update, Quarter ended, 31-DEC-2012 (Standalone)", "results"],
    ["Integrated Filing- Financial", "results"],
    ["Investor Presentation", "presentation"],
    ["Analysts/Institutional Investor Meet/Con. Call Updates", "concall"],
    ["Transcript of Analysts/Institutional Investor Meet/Con. Call", "concall"],
    ["Schedule of Analysts/Institutional Investor Meet/Con. Call", "concall"],
    ["Outcome of Board Meeting", "board"],
    ["Board meeting postponed", "board"],
    ["Dividend", "action"], ["Record Date", "action"], ["Buy back", "action"], ["Scheme of Arrangement for demerger", "action"],
    ["Disclosure under Insider Trading Regulation", "insider"],
    ["Disclosure under SEBI Takeover Regulations", "insider"],
    ["Reg.7(3) of SEBI (Substantial Acq of shares &Takeovers),1997", "insider"],
    ["Disc. under Reg.30 of SEBI (SAST) Reg.2011", "insider"],
    ["Credit Rating", "rating"],
    ["Loss of Share Certificates", "routine"], ["Loss of share certificate", "routine"], ["Copy of Newspaper Publication", "routine"], ["Closure of trading window", "routine"],
    ["Press Release", "other"], ["Updates", "other"], ["Acquisition", "other"], ["", "other"],
  ] as const)("%s -> %s", (subject, expected) => expect(categoriseAnnouncement(subject)).toBe(expected));

  it("treats null as other and flags routine notices", () => {
    expect(categoriseAnnouncement(null)).toBe("other");
    expect(isRoutine("Loss of Share Certificates")).toBe(true);
    expect(isRoutine("Press Release")).toBe(false);
  });
  it("puts routine first, so a noisy subject never reads as news", () => {
    expect(categoriseAnnouncement("Loss of share certificate - dividend warrant")).toBe("routine");
  });
});

describe("filterBySubject", () => {
  const recorder = () => {
    const calls: string[] = [];
    const q = { or: (f: string) => { calls.push(`or ${f}`); return q; }, not: (c: string, o: string, v: string) => { calls.push(`not ${c} ${o} ${v}`); return q; } };
    return { q, calls };
  };
  it("selects a category with one or() of its ilike patterns", () => {
    const { q, calls } = recorder();
    filterBySubject(q, "rating", false);
    expect(calls).toEqual(['or subject.ilike."%credit rating%"']);
  });
  it("hides routine notices by default with a not-ilike per routine pattern", () => {
    const { q, calls } = recorder();
    filterBySubject(q, null, false);
    expect(calls).toHaveLength(likePatterns("routine").length);
    expect(calls.every((c) => c.startsWith("not subject ilike %"))).toBe(true);
  });
  it("shows everything when routine notices are requested", () => {
    const { q, calls } = recorder();
    filterBySubject(q, null, true);
    expect(calls).toEqual([]);
  });
  it("defines other as the absence of every pattern", () => {
    const { q, calls } = recorder();
    filterBySubject(q, "other", false);
    expect(calls).toHaveLength(allLikePatterns().length);
  });
});

describe("timeline", () => {
  const ann = announcementItems([
    { attachment_url: "https://nsearchives.nseindia.in/a.pdf", subject: "Press Release", detail: "x", published_at: "2026-12-11T06:39:26.000Z" },
    { attachment_url: "https://nsearchives.nseindia.in/a.pdf", subject: "Press Release", detail: "duplicate", published_at: "2026-12-11T06:39:26.000Z" },
    { attachment_url: "https://nsearchives.nseindia.in/b.xml", subject: "Loss of Share Certificates", detail: null, published_at: "2026-12-10T10:00:00.000Z" },
    { attachment_url: "javascript:alert(1)", subject: "Bad link", detail: null, published_at: "2026-12-09T10:00:00.000Z" },
  ]);
  const cal = calendarItems([{ event_key: "nse|X|2026-12-22|Dividend", symbol: "X", company: "X Ltd", event_date: "2026-12-22", purpose: "Dividend", detail: "To consider dividend", source: "nse" }]);
  const news = newsItems([{ title: "Headline", source: "Mint", url: "https://news.example/h", published_at: "2026-12-10T18:00:00.000Z" }, { title: "No date", source: "x", url: "https://news.example/n", published_at: "" }]);

  it("labels PDF and other filings and drops unsafe links", () => {
    expect(ann[0].links).toEqual([{ label: "PDF", url: "https://nsearchives.nseindia.in/a.pdf" }]);
    expect(ann[3].links).toEqual([]);
  });
  it("de-duplicates on source and url and sorts newest first, upcoming meetings on top", () => {
    const merged = mergeTimeline(ann, cal, news);
    expect(merged.map((i) => i.title)).toEqual(["Board meeting: Dividend", "Press Release", "Headline", "Loss of Share Certificates", "Bad link"]);
  });
  it("keeps the same url under a different source as a separate item", () => {
    const url = "https://x.example/f.pdf";
    const nse = announcementItems([{ attachment_url: url, subject: "Press Release", detail: null, published_at: "2026-12-11T06:00:00.000Z" }]);
    const other = nse.map((i) => ({ ...i, id: `bse|${url}`, source: "BSE" }));
    expect(mergeTimeline(nse, other)).toHaveLength(2);
  });
  it("counts items by kind", () => {
    const counts = countByKind(mergeTimeline(ann, cal, news));
    expect(counts.get("routine")).toBe(1);
    expect(counts.get("board")).toBe(1);
    expect(counts.get("news")).toBe(1);
  });
  it("titles a result filing from its period and basis", () => {
    expect(resultTitle({ period: "Quarter Ended 30-Sep-2026", period_ended: null, is_consolidated: true, is_audited: false })).toBe("Financial results: Quarter Ended 30-Sep-2026 (consolidated, unaudited)");
    const [r] = resultItems([{ xbrl_url: "https://nsearchives.nseindia.in/r.xml", company: "X", period: null, period_ended: "2026-09-30", is_consolidated: null, is_audited: null, published_at: "2026-11-01T10:00:00Z" }]);
    expect(r.title).toBe("Financial results: period ended 2026-09-30");
    expect(r.links[0].label).toBe("XBRL");
  });
});

describe("IST helpers", () => {
  it("reads the IST day and clock of an instant", () => {
    expect(istDay("2026-12-11T20:00:00Z")).toBe("2026-12-12");
    expect(istTime("2026-12-11T06:39:26Z")).toBe("12:09");
  });
  it("names Today and Yesterday relative to now", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    expect(dayHeading("2026-12-11", now)).toBe("Today");
    expect(dayHeading("2026-12-10", now)).toBe("Yesterday");
    expect(dayHeading("2026-12-05", now)).toBe("Sat, 5 Dec, 2026");
  });
});
