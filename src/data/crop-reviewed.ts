/**
 * Companies whose own yearly business responsibility report (filed at NSE) names the crop.
 * BSE classification has no line for rice millers and does not separate cotton from other fibres.
 * Read by hand on 30 Dec 2026; nothing is added from a company name alone.
 */
export type Reviewed = { symbol: string; says: string; year: string; report: string };

export const COTTON: Reviewed[] = [
  { symbol: "AMBIKCO", says: "cotton yarn and knitted fabric", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_2709_WebXMLFile_20260828_123905743.xml" },
  { symbol: "AXITA", says: "cotton bales and cotton yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_20705_WebXMLFile_20260905_231333947.xml" },
  { symbol: "DCMNVL", says: "cotton yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_17552_WebXMLFile_20260831_180735203.xml" },
  { symbol: "DOLLAR", says: "hosiery from cotton and man-made fibre", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_541403_137202622215_BRSR_WebXMLFile_20260713_220341727.xml" },
  { symbol: "GAEL", says: "cotton yarn, among other goods", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_1937_WebXMLFile_20260812_201040457.xml" },
  { symbol: "HIMATSEIDE", says: "home linen and cotton yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_191_WebXMLFile_20260901_202008764.xml" },
  { symbol: "KITEX", says: "cotton garments for infants", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_6148_WebXMLFile_20260903_204905485.xml" },
  { symbol: "NITINSPIN", says: "cotton and blended yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_2354_WebXMLFile_20260825_154323041.xml" },
  { symbol: "SANATHAN", says: "cotton, polyester and technical yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_20370_WebXMLFile_20260819_194116648.xml" },
  { symbol: "SPORTKING", says: "cotton, blended and synthetic yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_20830_WebXMLFile_20260817_122253827.xml" },
  { symbol: "SUTLEJTEX", says: "cotton and synthetic yarn", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_2026_01072026_2_BRSR_WebXMLFile_20260702_210919740.xml" },
];

export const RICE: Reviewed[] = [
  { symbol: "CLSEL", says: "rice milled from paddy", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_19050_WebXMLFile_20260905_195330286.xml" },
  { symbol: "GRMOVER", says: "basmati rice", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_20861_WebXMLFile_20260906_154141165.xml" },
  { symbol: "KRBL", says: "basmati rice", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_1927_WebXMLFile_20260902_195357893.xml" },
  { symbol: "LTFOODS", says: "basmati and speciality rice", year: "2026-03-31", report: "https://nsearchives.nseindia.in/corporate/xbrl/BRSR_2472_WebXMLFile_20260908_110549281.xml" },
];
