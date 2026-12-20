import { DAILY_CAP_CODE } from "../../supabase/functions/_shared/ai-daily-cap";

export { DAILY_CAP_MESSAGE } from "../../supabase/functions/_shared/ai-daily-cap";

/**
 * Whether a failed ai-stock-analysis call was the site-wide daily cap. supabase-js
 * throws a FunctionsHttpError for any non-2xx answer and puts the unread Response
 * on `context`; the cap is the 429 whose body carries DAILY_CAP_CODE.
 */
export async function isDailyCapError(error: unknown): Promise<boolean> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response) || response.status !== 429) return false;
  try {
    const body: unknown = await response.clone().json();
    return typeof body === "object" && body !== null && (body as { code?: unknown }).code === DAILY_CAP_CODE;
  } catch {
    return false;
  }
}
