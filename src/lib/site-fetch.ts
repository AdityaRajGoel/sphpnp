/**
 * On the live site, data calls go to the site's own address instead of the API's. The browser then
 * asks no permission before each one (CORS: 56 extra round trips on a stock page) and opens no second
 * connection, and Cloudflare carries them. nginx serves both addresses from the same gateway.
 *
 * Sign-in and uploads still go to the API's own address, and so does everything on any other host.
 */
const LIVE_SITE = "www.sphpnp.com";
const CARRIED = /^\/(?:rest|functions)\/v1\//;
/** Refused before it reached the data: by a filter in front of the site, or a server without the route. */
const NOT_LET_THROUGH = [403, 404];

type Send = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function siteUrl(url: string, api: string, host: string): string | null {
  if (host !== LIVE_SITE || !url.startsWith(`${api}/`)) return null;
  const path = url.slice(api.length);
  return CARRIED.test(path) ? path : null;
}

/** The API answers in JSON, so a web page with one of these codes did not come from it. */
const isNotLetThrough = (answer: Response): boolean =>
  NOT_LET_THROUGH.includes(answer.status) && (answer.headers.get("content-type") ?? "").startsWith("text/html");

export function siteFetchFor(api: string, host: string, send: Send = (input, init) => fetch(input, init)): Send {
  let isOpen = true;
  return async (input, init) => {
    const own = isOpen ? siteUrl(String(input), api, host) : null;
    if (!own) return send(input, init);
    const answer = await send(own, init);
    if (!isNotLetThrough(answer)) return answer;
    isOpen = false;
    return send(input, init);
  };
}
