/**
 * The visitor's address, for rate limits and lockouts.
 *
 * A request reaches a function through two proxies we run: nginx appends the visitor's
 * address ($proxy_add_x_forwarded_for), then Envoy (use_remote_address: true) appends
 * nginx's. So X-Forwarded-For ends "<visitor>, <nginx>". Anything before those two came
 * from the visitor and is ignored: the first entry was forgeable, and a fresh forged value
 * on every guess walked straight past the admin lockout (Dec 2026).
 */
export function clientIp(req: Request): string {
  const hops = (req.headers.get("x-forwarded-for") ?? "").split(",").map((h) => h.trim()).filter(Boolean);
  if (hops.length >= 2) return hops[hops.length - 2];
  return hops[0] ?? "unknown";
}

const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

/** Password comparison that takes the same time however many leading characters match. */
export async function safeEqual(given: string, expected: string): Promise<boolean> {
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0 && given.length > 0;
}
