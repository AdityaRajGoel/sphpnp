/**
 * Whether a corporate action split the company in two, after which its earlier prices belong to a different
 * business. A "scheme of arrangement" is also how preference shares are issued as a bonus (TVS Motor,
 * August 2025), which changes nothing for the ordinary share.
 */
export const isDemerger = (description: string | null | undefined): boolean =>
  /demerger|scheme of arrangement/i.test(description ?? "") && !/bonus|ncrps|preference/i.test(description ?? "");

/** The day the company became what it is now, or "" when it has not been split up. */
export const demergedOn = (actions: readonly { ex_date: string; description?: string | null }[], today: string): string =>
  actions.filter((a) => a.ex_date <= today && isDemerger(a.description)).map((a) => a.ex_date).sort().at(-1) ?? "";
