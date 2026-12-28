/**
 * Two Indian government sources that allow reuse with credit: the RBI's weekly foreign exchange
 * reserves and Agmarknet's daily mandi prices beside the minimum support price. Pure parsing.
 */
import type { MonthlyRate } from "./world-reports.ts";

export const RESERVES_LIST_URL = "https://www.rbi.org.in/Scripts/WSSViewDetail.aspx?TYPE=Section&PARAM1=2";
export const reservesUrl = (id: number): string => `https://www.rbi.org.in/Scripts/WSSView.aspx?Id=${id}`;
export const RESERVES_SOURCE = "rbi-wss";

/** The weekly tables' numbers from the RBI's list, newest first. */
export const reserveIds = (html: string): number[] => [...new Set([...html.matchAll(/WSSView\.aspx\?Id=(\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => b - a);

const PARTS: [RegExp, string][] = [[/^1 Total Reserves/, "TOTAL"], [/^1\.1 Foreign Currency Assets/, "ASSETS"], [/^1\.2 Gold/, "GOLD"], [/^1\.3 SDRs/, "SDR"], [/^1\.4 Reserve Position/, "IMF"]];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** One week's reserves in millions of dollars: all of them, then their parts. Empty when the page is not the table. */
export function parseReserves(html: string): MonthlyRate[] {
  const day = /As on\s+([A-Z][a-z]+)\.?\s+(\d{1,2}),\s*(\d{4})/.exec(text(html));
  const month = day ? MONTHS.findIndex((m) => m.startsWith(day[1].toLowerCase())) : -1;
  if (!day || month < 0) return [];
  const period = `${day[3]}-${String(month + 1).padStart(2, "0")}-${day[2].padStart(2, "0")}`;
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])));
  const found = PARTS.flatMap(([label, part]): MonthlyRate[] => {
    const cells = rows.find((r) => label.test(r[0] ?? "") && r.length >= 3);
    // First the amount in crores of rupees, then in millions of dollars.
    const value = Number((cells?.[2] ?? "").replace(/,/g, "") || NaN);
    return Number.isFinite(value) && value > 0 ? [{ series: `RBIFX:${part}`, period, value }] : [];
  });
  return found.some((r) => r.series === "RBIFX:TOTAL") ? found : [];
}

export const mandiUrl = (date: string): string => `https://api.agmarknet.gov.in/v1/dashboard-default-data/?dashboard=marketwise_price_arrival&date=${date}`;

/** Agmarknet's crop names as a reader would write them. */
const CROPS: Record<string, string> = {
  "Bajra(Pearl Millet/Cumbu)": "Bajra (pearl millet)", "Barley(Jau)": "Barley (jau)", "Jowar(Sorghum)": "Jowar (sorghum)", "Maize": "Maize", "Paddy(Common)": "Paddy, common",
  "Paddy(Fine/Superfine/Grade A)": "Paddy, grade A", "Ragi(Finger Millet)": "Ragi (finger millet)", "Wheat": "Wheat", "Cotton": "Cotton", "Copra": "Copra", "Groundnut": "Groundnut",
  "Mustard": "Mustard", "Niger Seed(Ramtil)": "Niger seed (ramtil)", "Safflower": "Safflower", "Sesamum(Sesame,Gingelly,Til)": "Sesame (til)", "Soyabean": "Soybean", "Sunflower": "Sunflower",
  "Bengal Gram(Gram)(Whole)": "Chana (gram)", "Black Gram(Urd Beans)(Whole)": "Urad (black gram)", "Green Gram(Moong)(Whole)": "Moong (green gram)", "Lentil(Masur)(Whole)": "Masur (lentil)",
  "Red gram/Arhar/Tur(whole)": "Tur (arhar)", "Onion": "Onion", "Potato": "Potato", "Tomato": "Tomato",
};
const GROUPS: Record<string, string> = { "Cereals": "Cereals", "Fibre Crops": "Fibre", "Oil Seeds": "Oilseeds", "Pulses": "Pulses", "Vegetables": "Vegetables" };

export type MandiPrice = { crop: string; crop_group: string; price_date: string; price: number; arrivals: number | null; msp: number | null };
const amount = (value: unknown): number | null => { const n = typeof value === "string" && value.trim() ? Number(value) : NaN; return Number.isFinite(n) && n > 0 ? n : null; };
const shifted = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** The home page's table: three days of average prices, in rupees a quintal, and what arrived, in tonnes. */
export function parseMandi(json: unknown): MandiPrice[] {
  const records = (json as { data?: { records?: unknown } } | null)?.data?.records;
  if (!Array.isArray(records)) return [];
  return (records as Record<string, unknown>[]).flatMap((r) => {
    const day = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(r?.reported_date ?? ""));
    if (!day || typeof r.cmdt_name !== "string") return [];
    const newest = `${day[3]}-${day[2]}-${day[1]}`;
    const shared = { crop: CROPS[r.cmdt_name] ?? r.cmdt_name.replace(/\(/, " (").trim(), crop_group: GROUPS[String(r.cmdt_grp_name)] ?? String(r.cmdt_grp_name ?? "Other"), msp: amount(r.msp_price) };
    return ["as_on", "one_day_ago", "two_day_ago"].flatMap((when, i): MandiPrice[] => {
      const price = amount(r[`${when}_price`]);
      return price === null ? [] : [{ ...shared, price_date: shifted(newest, i), price, arrivals: amount(r[`${when}_arrival`]) }];
    });
  });
}
