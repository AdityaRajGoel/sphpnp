// Asking the SEC: it wants a contact address (SEC_USER_AGENT) and under ten requests a second. This makes about five.
export const AT_ONCE = 4;
/** Each of the four waits this long from one request to the next. */
export const PACE_MS = 800;
const TIMEOUT_MS = 30_000;
const START_LENGTH = 3000;

const ask = (url: string): Promise<Response> => fetch(url, { headers: { "User-Agent": Deno.env.get("SEC_USER_AGENT") ?? "" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
export async function readText(url: string): Promise<{ status: number; text: string | null }> {
  const res = await ask(url);
  if (!res.ok) { await res.body?.cancel(); return { status: res.status, text: null }; }
  return { status: res.status, text: await res.text() };
}

export async function readBytes(url: string): Promise<Uint8Array> {
  const res = await ask(url);
  if (!res.ok) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  return new Uint8Array(await res.arrayBuffer());
}

/** The first characters of a file. The SEC has no partial answers, so the rest is turned away as it comes. */
export async function readStart(url: string, length = START_LENGTH): Promise<string> {
  const res = await ask(url);
  if (!res.ok || !res.body) { await res.body?.cancel(); throw new Error(`HTTP ${res.status}`); }
  let start = "";
  // Leaving the loop cancels the download.
  for await (const piece of res.body.pipeThrough(new TextDecoderStream())) { start += piece; if (start.length >= length) break; }
  return start;
}

export async function read(url: string): Promise<{ status: number; body: unknown }> {
  const { status, text } = await readText(url);
  return { status, body: text === null ? null : JSON.parse(text) };
}

/** Runs the work a few at a time, each worker pausing so that the site is asked at a steady pace. */
export async function paced<T>(items: readonly T[], work: (item: T) => Promise<void>, atOnce = AT_ONCE): Promise<void> {
  const queue = items.values();
  await Promise.all(Array.from({ length: atOnce }, async () => {
    for (const item of queue) {
      const next = Date.now() + PACE_MS;
      await work(item);
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, next - Date.now())));
    }
  }));
}
