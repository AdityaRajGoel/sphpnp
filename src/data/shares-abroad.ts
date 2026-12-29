/**
 * Indian companies whose shares also trade in New York as American depositary
 * shares (ADS). One ADS stands for a fixed number of Indian shares. Each number
 * is from the company's own annual report to the US regulator (Form 20-F).
 * A bonus issue or split can change it: check these after one.
 */
export type ShareAbroad = {
  /** New York ticker, as in world_stocks. */
  us: string;
  /** NSE symbol. */
  nse: string;
  name: string;
  sharesPerAds: number;
  /** When the report was filed with the SEC. */
  filed: string;
  url: string;
};

const sec = (cik: number, accession: string, file: string): string =>
  `https://www.sec.gov/Archives/edgar/data/${cik}/${accession}/${file}`;

export const SHARES_ABROAD: readonly ShareAbroad[] = [
  // "One ADS continues to represent three equity shares" after the 1:1 bonus of August 2025.
  { us: "HDB", nse: "HDFCBANK", name: "HDFC Bank", sharesPerAds: 3, filed: "2026-07-29", url: sec(1144967, "000119312526322004", "d88195d20f.htm") },
  { us: "IBN", nse: "ICICIBANK", name: "ICICI Bank", sharesPerAds: 2, filed: "2026-07-20", url: sec(1103838, "000095010326010820", "dp249803_20f.htm") },
  { us: "INFY", nse: "INFY", name: "Infosys", sharesPerAds: 1, filed: "2026-06-15", url: sec(1067491, "000119312526270520", "infy-20260331.htm") },
  { us: "WIT", nse: "WIPRO", name: "Wipro", sharesPerAds: 1, filed: "2026-06-02", url: sec(1123799, "000119312526253514", "wit-20260331.htm") },
  // Each ADS still stands for one share after the 1 to 5 split of October 2024: holders got more ADSs.
  { us: "RDY", nse: "DRREDDY", name: "Dr. Reddy's Laboratories", sharesPerAds: 1, filed: "2026-05-29", url: sec(1135951, "000157587226000381", "rdy0899_20f.htm") },
];

export const abroadByNse = (symbol: string): ShareAbroad | undefined => SHARES_ABROAD.find((s) => s.nse === symbol);
export const abroadByUs = (symbol: string): ShareAbroad | undefined => SHARES_ABROAD.find((s) => s.us === symbol);
