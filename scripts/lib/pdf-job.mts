// What the jobs that read companies' PDFs share: fetching a document from an exchange, turning it into
// text, and sending what was read to the site. They run on a GitHub machine, which has pdftotext.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { get as httpsGet } from "node:https";

export const MAX_BYTES = 80e6;
const FETCH_TIMEOUT_MS = 90_000;
const TEXT_TIMEOUT_MS = 120_000;
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** What went wrong, with what lay behind it: "fetch failed" alone does not say whether the site refused, or never answered. */
export const reason = (e: unknown): string => {
  if (!(e instanceof Error)) return String(e);
  return e.cause instanceof Error ? `${e.message} (${e.cause.message})` : e.message;
};

export async function get(url: string, headers: Record<string, string>): Promise<Response> {
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9", ...headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

/** The same request without Node's strict check of the answer's headers: some of BSE's files come with a stray space after one. */
function lenientBytes(url: string, headers: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const request = httpsGet(url, { headers: { "User-Agent": USER_AGENT, ...headers }, insecureHTTPParser: true, timeout: FETCH_TIMEOUT_MS }, (res) => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`HTTP ${res.statusCode}`)); return; }
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (part: Buffer) => { size += part.length; if (size > MAX_BYTES) request.destroy(new Error("file too large")); else parts.push(part); });
      res.on("end", () => resolve(Buffer.concat(parts)));
      res.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("timed out")));
    request.on("error", reject);
  });
}

export async function bytesOf(url: string, headers: Record<string, string>): Promise<Buffer> {
  try {
    return Buffer.from(await (await get(url, headers)).arrayBuffer());
  } catch (e) {
    const cause = e instanceof Error && e.cause instanceof Error ? e.cause.message : "";
    if (!/HTTP\/1\.1 protocol/.test(cause)) throw e;
    return lenientBytes(url, headers);
  }
}

/** A document's text, as laid out on the page or in the order it is meant to be read. */
export function pdfText(pdf: string, target: string, layout: boolean): string {
  execFileSync("pdftotext", [...(layout ? ["-layout"] : []), pdf, target], { stdio: "ignore", timeout: TEXT_TIMEOUT_MS });
  return readFileSync(target, "utf8");
}

/** Sends to one of the site's sync functions. Env: SUPABASE_ANON_KEY, MARKET_SYNC_SECRET. */
export async function postTo<T>(url: string, body: unknown): Promise<T> {
  const send = () => fetch(url, {
    method: "POST", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, "x-sync-secret": process.env.MARKET_SYNC_SECRET ?? "" },
  });
  // Reading a long document holds everything else up, so a connection the site closed meanwhile is only
  // noticed on sending. The second try opens a new one; what is sent replaces the same row, so twice is safe.
  const res = await send().catch((e: unknown) => {
    if (e instanceof TypeError) return send();
    throw e;
  });
  if (!res.ok) throw new Error(`${new URL(url).pathname.split("/").pop()}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}
