import { describe, expect, it } from "vitest";
import { parseMandi, parseReserves, reserveIds } from "../../supabase/functions/_shared/india-reports";

const cells = (...c: string[]) => `<tr>${c.map((x) => `<td class="x">${x}</td>`).join("")}</tr>`;

describe("the RBI's weekly reserves", () => {
  const page = `<table>${cells("Item", "As on December 18, 2026", "Variation over")}${cells("1 Total Reserves", "6471516", "700869", "-18716", "-1173")}${cells("1.1 Foreign Currency Assets&nbsp;#", "5398198", "584629", "2025")}${cells("1.2 Gold", "8,61,390", "93,289", "-20350")}${cells("1.3 SDRs", "168275", "18224")}</table>`;
  it("reads the dollar column, not the rupee one", () => {
    expect(parseReserves(page)).toEqual([
      { series: "RBIFX:TOTAL", period: "2026-12-18", value: 700869 }, { series: "RBIFX:ASSETS", period: "2026-12-18", value: 584629 },
      { series: "RBIFX:GOLD", period: "2026-12-18", value: 93289 }, { series: "RBIFX:SDR", period: "2026-12-18", value: 18224 },
    ]);
  });
  it("finds nothing in another page or a table without its total", () => {
    expect(parseReserves("<html>Under maintenance</html>")).toEqual([]);
    expect(parseReserves(page.replace("1 Total Reserves", "Loans"))).toEqual([]);
  });
  it("lists the weekly tables newest first, once each", () => {
    expect(reserveIds('<a href=WSSView.aspx?Id=28909>a</a><a href="WSSView.aspx?Id=28924">b</a><a href=WSSView.aspx?Id=28909>c</a>')).toEqual([28924, 28909]);
  });
});

describe("mandi prices", () => {
  const record = { cmdt_name: "Red gram/Arhar/Tur(whole)", cmdt_grp_name: "Pulses", msp_price: "8450.00", reported_date: "01-01-2027", as_on_price: "9299.58", as_on_arrival: "3057.92", one_day_ago_price: null, one_day_ago_arrival: null, two_day_ago_price: "9389.12", two_day_ago_arrival: "3437.65" };
  it("gives each day with a price its own row, across a new year", () => {
    expect(parseMandi({ status: "success", data: { records: [record] } })).toEqual([
      { crop: "Tur (arhar)", crop_group: "Pulses", price_date: "2027-01-01", price: 9299.58, arrivals: 3057.92, msp: 8450 },
      { crop: "Tur (arhar)", crop_group: "Pulses", price_date: "2026-12-30", price: 9389.12, arrivals: 3437.65, msp: 8450 },
    ]);
  });
  it("keeps a vegetable without a support price", () => expect(parseMandi({ data: { records: [{ ...record, cmdt_name: "Onion", cmdt_grp_name: "Vegetables", msp_price: null }] } })[0]).toMatchObject({ crop: "Onion", msp: null }));
  it("finds nothing on a day without a table", () => expect(parseMandi({ status: false, data: [] })).toEqual([]));
});
