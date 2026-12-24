/**
 * The JSON object a caller posted, or {} for anything else.
 *
 * `req.json().catch(() => ({}))` only covers unparseable text: `null` is valid JSON, came
 * through as null, and the handler answered 500 when it read a field of it.
 */
// deno-lint-ignore no-explicit-any
export async function readJsonObject<T extends object = Record<string, any>>(req: Request): Promise<Partial<T>> {
  const body: unknown = await req.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Partial<T>) : {};
}
