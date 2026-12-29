/** Fetches from a source that stalls or fails now and then: one try for each limit in milliseconds. A 4xx is an answer, not a fault. */
export async function askAgain(url: string, init: RequestInit, limits: readonly number[], get: typeof fetch = fetch): Promise<Response> {
  const [limit, ...rest] = limits;
  try {
    const res = await get(url, { ...init, signal: AbortSignal.timeout(limit) });
    if (res.status < 500 || rest.length === 0) return res;
    await res.body?.cancel();
  } catch (err) {
    if (rest.length === 0) throw err;
  }
  return askAgain(url, init, rest, get);
}
