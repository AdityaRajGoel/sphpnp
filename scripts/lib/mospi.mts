// The statistics ministry's API (api.mospi.gov.in). It only negotiates legacy TLS renegotiation,
// which Deno refuses, so Node asks for it; the certificate is still verified. Reuse is allowed with
// credit, and figures we work out ourselves must be marked as ours (mospi.gov.in/CopyrightPolicy).

import https from "node:https";
import crypto from "node:crypto";

export type Row = Record<string, unknown>;
type Answer = { data?: Row[]; meta_data?: { totalPages?: number } };

const API = "https://api.mospi.gov.in/api/";
const TIMEOUT_MS = 30_000;
const PAUSE_MS = 400;
/** The consumer price calls refuse more than 100 rows a page, the others more than 200. */
const PAGE_ROWS = 100;
const MAX_PAGES = 30;
const agent = new https.Agent({ secureOptions: crypto.constants.SSL_OP_LEGACY_SERVER_CONNECT, keepAlive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function getJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { agent, headers: { "User-Agent": "Mozilla/5.0 (sphpnp macro collector)", Accept: "application/json" }, timeout: TIMEOUT_MS }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => {
        if ((res.statusCode ?? 500) >= 400) return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        try { resolve(JSON.parse(body)); } catch { reject(new Error(`not JSON from ${url}`)); }
      });
    });
    req.on("timeout", () => req.destroy(new Error(`timeout for ${url}`)));
    req.on("error", reject);
  });
}

/** Every row of one query, page by page. `pages` stops earlier. An unpublished month answers with none. */
export async function rowsOf(path: string, { rows = PAGE_ROWS, pages = MAX_PAGES } = {}): Promise<Row[]> {
  const found: Row[] = [];
  for (let page = 1; page <= pages; page++) {
    const answer = await getJson(`${API}${path}&Format=JSON&limit=${rows}&page=${page}`) as Answer;
    found.push(...(answer.data ?? []));
    await sleep(PAUSE_MS);
    if (page >= (answer.meta_data?.totalPages ?? 1)) break;
  }
  return found;
}
