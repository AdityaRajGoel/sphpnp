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

/** The API answers in JSON, so an error that is a web page did not come from it. */
const isErrorPage = (answer: Response): boolean => !answer.ok && (answer.headers.get("content-type") ?? "").startsWith("text/html");
const isNotLetThrough = (answer: Response): boolean => NOT_LET_THROUGH.includes(answer.status) && isErrorPage(answer);

const TOO_MANY = 429;
/** Pages show the message of a failed call, and the web server's is a page of HTML. */
function readable(answer: Response): Response {
  if (!isErrorPage(answer)) return answer;
  const message = answer.status === TOO_MANY
    ? "Too many requests came from your connection at once. Please wait a minute and load the page again."
    : "The data service did not answer. Please try again in a few minutes.";
  return new Response(JSON.stringify({ message }), { status: answer.status, statusText: answer.statusText, headers: { "Content-Type": "application/json" } });
}

export function siteFetchFor(api: string, host: string, send: Send = (input, init) => fetch(input, init)): Send {
  let isOpen = true;
  return async (input, init) => {
    const own = isOpen ? siteUrl(String(input), api, host) : null;
    if (!own) return readable(await send(input, init));
    const answer = await send(own, init);
    if (!isNotLetThrough(answer)) return readable(answer);
    isOpen = false;
    return readable(await send(input, init));
  };
}
