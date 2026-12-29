import { describe, expect, it } from "vitest";
import { type CompanySales, mergeSales, parseTaiwanSales, salesList } from "../../supabase/functions/_shared/taiwan-sales";

const HEADER = "\uFEFF出表日期,資料年月,公司代號,公司名稱,產業別,營業收入-當月營收,營業收入-上月營收,營業收入-去年當月營收,營業收入-上月比較增減(%),營業收入-去年同月增減(%),累計營業收入-當月累計營收,累計營業收入-去年累計營收,累計營業收入-前期比較增減(%),備註";
const CHIPS = '"1151217","11511","2330","台積電","半導體業","561906541","586890319","343613802","-4.25","63.52","5047523834","3474050704","45.29","因先進製程產品需求增加所致。"';
const NEW_YEAR = '"1160110","11601","2330","台積電","半導體業","600000000","590000000","400000000","1","50","600000000","400000000","50","-"';
const LOSS = '"1151217","11511","2882","國泰金","金融保險業","-1500","22930456","0","-1","-1","273204511","0","-5.4","-"';

describe("monthly sales of Taiwan's listed companies", () => {
  it("reads a company's month, the month before and the same month a year ago, in dollars", () => {
    expect(parseTaiwanSales(`${HEADER}\r\n${CHIPS}\r\n`)).toEqual([{
      code: "2330", toDate: 5047523834000, toDateBefore: 3474050704000,
      months: [{ month: "2026-11-01", sales: 561906541000, yearAgo: 343613802000 }, { month: "2026-10-01", sales: 586890319000, yearAgo: null }],
    }]);
  });
  it("takes December as the month before January", () => {
    expect(parseTaiwanSales(`${HEADER}\n${NEW_YEAR}`)[0].months.map((m) => m.month)).toEqual(["2027-01-01", "2026-12-01"]);
  });
  it("keeps a month of negative income and leaves out a year ago of nothing", () => {
    expect(parseTaiwanSales(`${HEADER}\n${LOSS}`)[0]).toMatchObject({ toDateBefore: null, months: [{ sales: -1500000, yearAgo: null }, {}] });
  });
  it("reads nothing from a file whose columns have changed, or an error page", () => {
    expect(parseTaiwanSales(`${HEADER.replace("去年當月營收", "別的")}\n${CHIPS}`)).toEqual([]);
    expect(parseTaiwanSales("<html><body>Not found</body></html>")).toEqual([]);
  });

  const held: CompanySales = { toDate: 40, toDateBefore: 30, months: [{ month: "2026-10-01", sales: 9, yearAgo: 8 }, { month: "2026-09-01", sales: 7, yearAgo: 6 }] };
  it("adds a new month to those held, with the month before as corrected and its year ago kept", () => {
    const fresh: CompanySales = { toDate: 51, toDateBefore: 41, months: [{ month: "2026-11-01", sales: 11, yearAgo: 10 }, { month: "2026-10-01", sales: 9.5, yearAgo: null }] };
    expect(mergeSales(held, fresh)).toEqual({ toDate: 51, toDateBefore: 41, months: [{ month: "2026-11-01", sales: 11, yearAgo: 10 }, { month: "2026-10-01", sales: 9.5, yearAgo: 8 }, { month: "2026-09-01", sales: 7, yearAgo: 6 }] });
    expect(mergeSales(null, fresh)).toEqual(fresh);
  });
  it("keeps two years and never goes back to an older file", () => {
    const many: CompanySales = { toDate: 1, toDateBefore: 1, months: Array.from({ length: 24 }, (_, i) => ({ month: `${2025 - Math.floor(i / 12)}-${String(12 - (i % 12)).padStart(2, "0")}-01`, sales: i, yearAgo: null })) };
    expect(mergeSales(many, { toDate: 2, toDateBefore: 1, months: [{ month: "2026-01-01", sales: 5, yearAgo: 4 }] }).months).toHaveLength(24);
    expect(mergeSales(held, { toDate: 3, toDateBefore: 2, months: [{ month: "2026-08-01", sales: 1, yearAgo: 1 }] })).toEqual(held);
  });

  const company = (symbol: string, month: string, sales: number) => ({ symbol, name: symbol, slug: symbol, data: { toDate: sales * 2, toDateBefore: null, months: [{ month, sales, yearAgo: 1 }] } });
  it("lists the companies by sales once nearly all have reported the month", () => {
    const all = Array.from({ length: 10 }, (_, i) => company(`${i}.TW`, "2026-11-01", i + 1));
    expect(salesList(all)).toMatchObject({ month: "2026-11-01", companies: [{ symbol: "9.TW", sales: 10, yearAgo: 1, toDate: 20, toDateBefore: null }, ...Array.from({ length: 9 }, () => ({}))] });
    expect(salesList([...all.slice(0, 9), company("late.TW", "2026-10-01", 99)])?.companies.map((c) => c.symbol)).not.toContain("late.TW");
    expect(salesList([...all.slice(0, 5), ...all.slice(5).map((c) => company(c.symbol, "2026-10-01", 1))])).toBeNull();
    expect(salesList([])).toBeNull();
  });
});
