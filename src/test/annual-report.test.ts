import { describe, expect, it } from "vitest";
import { agreedForeign, readCustomers, readForeign, readRegions, readResearch, sureForeign } from "../../supabase/functions/_shared/annual-report";

const CR = 1e7;
const cr = (n: number) => Math.round(n * CR);
const LAKH = 1e5;

describe("readForeign", () => {
  it("reads a two-year table with its unit above", () => {
    const text = "Foreign Exchange Earnings and Outgo\nare mentioned below:\n(₹ in crores)\nFY 2025-26 FY 2024-25\nForeign exchange earnings   1,466   1,485\nForeign exchange outgo   6,818   6,281\nIncludes all Indian subsidiaries";
    expect(readForeign(text)).toEqual({ earned: [1466 * CR, 1485 * CR], spent: [6818 * CR, 6281 * CR] });
  });
  it("turns the years round when the older one is printed first", () => {
    const text = "Foreign Exchange Earnings and Outgo (₹ in Lakhs)\nParticulars   2024-25   2025-26\nForeign exchange earned   100.00   250.50\nForeign exchange used   40.00   30.00";
    expect(readForeign(text)).toEqual({ earned: [25_050_000, 100 * LAKH], spent: [30 * LAKH, 40 * LAKH] });
  });
  it("does not read a heading's dash as nothing spent when its parts follow", () => {
    expect(readForeign("Foreign exchange earnings and outgo:\n(Amount in millions)\nForeign Exchange Inflow   105.67   ---\nForeign Exchange Outflow   ---   ---\n-Capital Expenditure   6.26   ---\n-Purchase of Goods   40.55   ---\nTotal   54.09   ---"))
      .toEqual({ earned: [105_670_000, null], spent: null });
  });
  it.each(["S. No", "Sr. No", "Sl No", "S.No"])("does not take the heading %s for the word no", (serial) => {
    expect(readForeign(`3. Foreign exchange earnings and outgo:\n${serial} Foreign Exchange Earnings and Outgo   2025 - 2026   2024-2025\n1.   Earnings in foreign exchange   81,325.19   74,291`)).toBeNull();
    expect(readForeign("There was no foreign exchange earnings and outgo during the year.")).toEqual({ earned: [0, null], spent: [0, null] });
  });
  it("reads a rupee sign that came out as another letter, and a unit after the figure", () => {
    expect(readForeign("B. FOREIGN EXCHANGE EARNINGS AND OUTGO:\n(` in Crores)\n• Foreign Exchange Outgo:   H 3,878.09\n• Foreign Exchange Earned (FOB Basis):   H 6,705.74"))
      .toEqual({ earned: [cr(6705.74), null], spent: [cr(3878.09), null] });
    expect(readForeign("FOREIGN EXCHANGE EARNINGS AND OUTGO:\ni.   Total Foreign Exchange earnings : ` 40,163.59 million\nii. Total Foreign Exchange outgo   : ` 8,781.74 million\n112"))
      .toEqual({ earned: [40_163_590_000, null], spent: [8_781_740_000, null] });
  });
  it("reads inflow and outflow under the heading", () => {
    expect(readForeign("c. Foreign Exchange Earnings and Outgo:\nas under:\nInflow - Rs. 1,520.91 Lakhs\nOutflow - Rs. 19,882.45 Lakhs"))
      .toEqual({ earned: [152_091_000, null], spent: [1_988_245_000, null] });
  });
  it("reads a sentence", () => {
    expect(readForeign("Foreign Exchange Earnings and Outgo\nThe foreign exchange earned in terms of actual inflows during the year\nwas ₹ 12.50 crore and the foreign exchange outgo in terms of actual\noutflows was Nil."))
      .toEqual({ earned: [cr(12.5), null], spent: [0, null] });
  });
  it("gives nothing without a unit, or for a mention with no figures", () => {
    expect(readForeign("Foreign Exchange Earnings and Outgo\nForeign exchange earnings   1,466   1,485")).toBeNull();
    expect(readForeign("absorption, foreign exchange earnings and outgo, as required under Section 134(3)(m) of the Act\nare in Annexure 5, page 112.")).toBeNull();
  });
  it("reads its own part of a line that runs on into the next column", () => {
    expect(readForeign("Foreign Exchange Earnings and Outgo      dealers across the country, and\nthe details are below   (₹ in crores)      Uprising Science Private Limited\n   FY 2025-26   FY 2024-25\nForeign exchange earnings   1,466   1,485   Uprising Science Private Limited\nplant-based ingredients to   Foreign exchange outgo   6,818   6,281   were accepted by the Board."))
      .toEqual({ earned: [1466 * CR, 1485 * CR], spent: [6818 * CR, 6281 * CR] });
  });
  it("does not take a heading's years for figures, and adds imports to the rest of what was spent", () => {
    expect(readForeign("Foreign exchange earnings and outgoings for the year*:   FY 26   FY 25   (` in million)\nForeign exchange earnings   36,408   32,096\nForeign exchange outgoings   7,058   6,332")?.earned).toEqual([36_408_000_000, 32_096_000_000]);
    expect(readForeign("(H crore)\nForeign exchange earnings and outgo   FY 2026   FY 2025\na. Foreign exchange earnings   2,14,844   2,00,801\nb. CIF Value of imports   101   117\nc. Expenditure in foreign currency   87,204   79,991"))
      .toEqual({ earned: [214_844 * CR, 200_801 * CR], spent: [87_305 * CR, 80_108 * CR] });
  });
  it("reads a label that runs on below its figures", () => {
    expect(readForeign("C. FOREIGN EXCHANGE EARNINGS AND OUTGO\n(` in million)\nParticulars   2025-26   2024-25\nForeign exchange outgo   16,435.54   14,955.60\nin terms of actual out\nflows\nForeign exchange   18,521.97   18,760.93\nearned in terms of actual\ninflows"))
      .toEqual({ earned: [18_521_970_000, 18_760_930_000], spent: [16_435_540_000, 14_955_600_000] });
  });
  it("reads sentences however they put it", () => {
    expect(readForeign("C. FOREIGN EXCHANGE EARNINGS AND\nOUTGO\nDuring the year under review, the Company earned\nforeign exchange amounting to ₹2,132.85 lakh\n(Previous Year: ₹2,828.26 lakh) and utilised foreign\nexchange amounting to ₹ 2,411.50 lakh (Previous\nYear: ₹1,980.91 lakh)."))
      .toEqual({ earned: [213_285_000, null], spent: [241_150_000, null] });
    expect(readForeign("1 a.Foreign Exchange Earnings and Outflow\nDuring the year, the total foreign exchange used was Rs. 445.67 lakhs and t he total foreign exchange\nearned was Rs. 12,371.61 lakhs."))
      .toEqual({ earned: [1_237_161_000, null], spent: [44_567_000, null] });
    // A unit after "/-" wins over it, and a small amount with only "/-" is not taken.
    expect(readForeign("FOREIGN EXCHANGE EARNING AND OUTGO:\nThe Foreign Exchange Earnings during the year under review was Rs. 3852.18/- Lakhs and\nOutgo on account of the operation of the Company during the year was Rs. Nil/-.")).toEqual({ earned: [385_218_000, null], spent: [0, null] });
    expect(readForeign("Foreign exchange earnings and outgo\nForeign exchange earned: Rs. 12.50/-")).toBeNull();
    // "Nil" belongs to the side it stands beside, not to both.
    expect(readForeign("The details of Foreign Exchange earnings and outgo are as\nmentioned below:\nTotal Foreign Exchange Earnings: Nil\nTotal Foreign Exchange Outgo: H 4,25,02,731/-")).toEqual({ earned: [0, null], spent: [42_502_731, null] });
    expect(readForeign("D. Foreign Exchange Earnings and Outgo\nForeign exchange inflow is NIL and outflow is Rs. 53.34\nLakhs during the year under review (P.Y.: Inflows: Nil;\nOutflows: Rs. 374.53 Lakhs).")).toEqual({ earned: [0, null], spent: [5_334_000, null] });
    expect(readForeign("Foreign Exchange Earnings and Outgo\nDuring the year under review, the foreign exchange earnings and outgo was NIL\n(previous year NIL).")).toEqual({ earned: [0, null], spent: [0, null] });
  });
  it("needs the page's own reading and one other to agree", () => {
    const own = { earned: [10, null] as [number, null], spent: [4, null] as [number, null] };
    expect(sureForeign(own, [null, { earned: [10, null], spent: null }, own])).toEqual(own);
    expect(sureForeign(null, [own, own])).toBeNull();
  });
  it("keeps only the figures both readings give", () => {
    const one = { earned: [10, 5] as [number, number], spent: [7, null] as [number, null] };
    expect(agreedForeign(one, { earned: [10, 6], spent: [8, null] })).toEqual({ earned: [10, null], spent: null });
    expect(agreedForeign(one, null)).toBeNull();
  });
});

describe("readRegions", () => {
  const apollo = "Year ended   Year ended\nParticulars\nMarch 31, 2026   March 31, 2025\nRevenue from contracts with customers disaggregated on the\nbasis of geographical region\nIndia   20,368.26   18,600.38\nOutside India   2,015.36   1,395.91\nTotal   22,383.62   19,996.29\n(v) Movement in contract liabilities:";
  it("reads sales in India and abroad when they add up to a total near the company's sales", () => {
    expect(readRegions(apollo, 22_600 * CR)).toEqual({ rows: [{ name: "India", now: cr(20368.26), before: cr(18600.38) }, { name: "Outside India", now: cr(2015.36), before: cr(1395.91) }], total: [cr(22383.62), cr(19996.29)] });
  });
  it("works the unit out from the company's sales", () => {
    const text = "Total   83,956.78   88,437.30\nRevenue from operations by geography\n- Within India   43,842.61   41,156.04\n- Outside India   40,114.17   47,281.26\nTotal Revenue from operations   83,956.78   88,437.30";
    expect(readRegions(text, 8_396 * CR)?.rows.map((r) => [r.name, Math.round(r.now / CR)])).toEqual([["India", 4384], ["Outside India", 4011]]);
  });
  it("steps over a subtotal, knows countries by name, and takes sales where assets stand beside them", () => {
    const larsen = "v crore\nRevenue\n2025-26   2024-25\nIndia (i)   100.00   90.00\nForeign countries (ii):\nQatar   20.00   15.00\nSultanate of Oman   10.00   5.00\nOther countries   5.00   5.00\nTotal foreign countries (ii)   35.00   25.00\nTotal (i+ii)   135.00   115.00";
    expect(readRegions(larsen, 136 * CR)?.rows.map((r) => r.name)).toEqual(["India", "Qatar", "Oman", "Other countries"]);
    const page = "Segment revenue*   Non-current assets**\nMarch 31, 2026   March 31, 2025   March 31, 2026   March 31, 2025\nIndia   52,345.93   49,182.07   8,896.18   8,538.34\nRest of the world   121.83   167.02   -   -\nTotal   52,467.76   49,349.09   8,896.18   8,538.34";
    expect(readRegions(page, 5_247 * CR)?.rows.map((r) => [r.name, r.now])).toEqual([["India", 52_345_930_000], ["Rest of the world", 121_830_000]]);
  });
  it("reads lettered rows with a subtotal, and drops a column of percentages", () => {
    const forge = "7.1 Segment revenue from external customers**\na Within India   51,692.92   36,091.80\nb Outside India\nEurope   60,402.82   50,759.64\nUSA   38,094.34   36,841.92\nOthers   17,926.45   27,534.67\nSubtotal   116,423.61   115,136.23\nTotal   168,116.53   151,228.03";
    expect(readRegions(forge, 16_812 * CR)?.rows.map((r) => r.name)).toEqual(["India", "Europe", "USA", "Others"]);
    expect(readRegions("Revenue by region (₹ crore)\nEurope   6,311   60.8\nIndia   4,069   39.2\nTotal   10,380   100.0", 10_560 * CR)?.rows[0]).toEqual({ name: "Europe", now: 6311 * CR, before: null });
  });
  it("is not thrown by a figure like 2080.87, or a comma the font lost", () => {
    const lt = "Revenue\nParticulars\n2025-26   2024-25\nIndia (i)   132136.15   128168.58\nForeign countries (ii):\nUnited Kingdom   2480.38   2080.87\nSultanate of Oman   7989.22   4160.25\nTotal foreign countries (ii)   10469.60   6241.12\nTotal (i+ii)   142605.75   134409.70";
    expect(readRegions(lt, 142_605 * CR)?.rows).toEqual([{ name: "India", now: 132136.15 * CR, before: 128168.58 * CR }, { name: "United Kingdom", now: 2480.38 * CR, before: 2080.87 * CR }, { name: "Oman", now: 7989.22 * CR, before: 4160.25 * CR }]);
    const tcs = "Geographical revenue\n(H crore)\nMarch 31, 2026   March 31, 2025\nAmericas (1)   1,34,998   1,27,870\nEurope (2)   87,467   79,487\nIndia   15,775   22,060\nOthers   28,781   25 907\nTotal   2,67,021   2,55,324";
    expect(readRegions(tcs, 267_021 * CR)?.rows.at(-1)).toEqual({ name: "Others", now: 28_781 * CR, before: 25_907 * CR });
  });
  it("leaves a table that does not add up, one of assets, and one far from the company's sales", () => {
    expect(readRegions(apollo.replace("2,015.36", "2,515.36"), 22_600 * CR)).toBeNull();
    expect(readRegions(apollo.replace("Revenue from contracts with customers disaggregated on the", "Segment non-current assets on the"), 22_600 * CR)).toBeNull();
    expect(readRegions(apollo, 3_000 * CR)).toBeNull();
  });
  it("leaves a table whose rows are not places", () => {
    expect(readRegions("Revenue\nDomestic sales   100.00   90.00\nExport incentives   20.00   10.00\nScrap   5.00   5.00\nTotal   125.00   105.00", 125 * CR)).toBeNull();
  });
});

describe("readCustomers", () => {
  it("counts the customers above a tenth of sales, with the company's own sentence", () => {
    expect(readCustomers("(vii) During the year ended March 31, 2026 and March 31, 2025, the Company had one customer that individually contributed\nmore than 10% of total revenue.\n28 OTHER INCOME"))
      .toEqual({ count: 1, said: "During the year ended March 31, 2026 and March 31, 2025, the Company had one customer that individually contributed more than 10% of total revenue." });
  });
  it("knows when there is none", () => {
    expect(readCustomers("C. Information about major customer\nThere are no transactions with single customer which amounts to 10% or more of the Group's revenue.\nD. Segment Assets")?.count).toBe(0);
    expect(readCustomers("As the Company does not have revenue from any significant external customer amounting to 10%\nor more of the Company’s total revenue, the related information as required under paragraph 34\nof Ind AS 108 has not been disclosed.")?.count).toBe(0);
  });
  it("cuts away the table or heading in front, and leaves counts by segment", () => {
    expect(readCustomers("External 2,711.26 3,340.78\nNet Sales 24,541.72 26,953.50\nNote: There was one customer (` 2,454.67 lakhs) during FY 25-26 who contributed 10% or more to the company’s revenue."))
      .toEqual({ count: 1, said: "There was one customer (₹ 2,454.67 lakhs) during FY 25-26 who contributed 10% or more to the company’s revenue." });
    expect(readCustomers("Information about major customers (from external customers) i) During the year ended 31 March 2026, Group does not have transactions with any single external customer having 10% or more of its revenue.")?.said).toMatch(/^During the year/);
    expect(readCustomers("Three customers in Sugar and two customers in Cogen individually contribute to more than 10% of the revenue of respective segment.")).toBeNull();
  });
  it("keeps the count but not a sentence whose amount has lost its unit", () => {
    expect(readCustomers("Revenue from one customer which individually constitutes more than 10 percent of the Company's total revenue is ₹19,068.37 (previous year ₹19,774.03).")).toEqual({ count: 1, said: null });
  });
  it("is silent about ten per cent of something else", () => {
    expect(readCustomers("The Company has back-to-back pass-through arrangements for most of customers.\n10% appreciation of the functional currency would result in a decrease in revenue by 262 million.")).toBeNull();
  });
});

describe("readResearch", () => {
  it("takes the total when capital and running costs add up to it", () => {
    expect(readResearch("Expenditure incurred on Research and Development\n(` in crores)\nParticulars   2025-26   2024-25\nCapital   10.00   8.00\nRecurring   90.50   72.00\nTotal   100.50   80.00\nTotal R&D expenditure as a percentage of turnover   1.2%   1.1%")).toEqual([cr(100.5), 80 * CR]);
  });
  it("does not take a table beside it for research", () => {
    expect(readResearch("Expenditure incurred on Research & Development:   FOREIGN EXCHANGE EARNINGS AND OUTGO:\nv crore   v crore\nCapital   2.43   Foreign Exchange earned   35,977.69\nRecurring   175.29   Foreign Exchange saved   4,088.60\nTotal   177.73   Total   40,066.29")).toBeNull();
  });
  it("gives nothing when they do not", () => {
    expect(readResearch("Expenditure on R&D (` in crores)\nCapital   10.00   8.00\nRecurring   90.50   72.00\nTotal   120.50   80.00")).toBeNull();
  });
});
