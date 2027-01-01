/** Reads behind /calendar. A source that fails is named; the others still show. */
import { supabase } from "@/integrations/supabase/client";
import { getIpos } from "@/lib/ipo";
import {
  WINDOW, actionEntries, bondEntries, companyEntries, economyEntries, expiryEntries, holidayEntries, ipoEntries, lockInEntries, mcxEntries, worldEntries,
  type ActionRow, type Entry, type LockIn, type MaturingBond, type PayoutDate,
} from "@/lib/market-calendar";
import { addDays } from "@/lib/results-calendar";
import { resultsBetween } from "@/lib/world-stocks";
import { allPages } from "../../supabase/functions/_shared/paging";
import type { CalendarEvent } from "@/lib/market-data";

type Query = ReturnType<typeof supabase.from>;
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const table = (name: string) => supabase.from(name as never) as Query;

/** `asOf` is the newest day any row of the source was read or dated; null when the table carries none. */
type Read = { entries: Entry[]; asOf: string | null };
export type SourceId = "meetings" | "actions" | "ipos" | "lockIns" | "bonds" | "mcx" | "world";
export type CalendarData = { entries: Entry[]; asOf: Partial<Record<SourceId, string>>; failed: SourceId[] };

const newest = (days: (string | null | undefined)[]): string | null => days.reduce<string | null>((max, d) => (d && (!max || d > max) ? d.slice(0, 10) : max), null);

async function meetings(from: string, to: string): Promise<Read> {
  const rows = await allPages<CalendarEvent & { updated_at?: string; fetched_at?: string }>((a, b) =>
    table("corporate_calendar").select("*").gte("event_date", from).lte("event_date", to).order("event_key").range(a, b) as unknown as Page<CalendarEvent>);
  return { entries: companyEntries(rows, from, to), asOf: newest(rows.map((r) => r.updated_at ?? r.fetched_at)) };
}

async function actions(from: string, to: string): Promise<Read> {
  const [rows, payouts] = await Promise.all([
    allPages<ActionRow & { fetched_at: string }>((a, b) =>
      table("fundamentals_corporate_actions").select("symbol,ex_date,action_type,value,description,fetched_at").gte("ex_date", from).lte("ex_date", to).order("id").range(a, b) as unknown as Page<ActionRow & { fetched_at: string }>),
    allPages<PayoutDate>((a, b) =>
      table("nse_trust_payouts").select("symbol,ex_date,amount").gte("ex_date", from).lte("ex_date", to).order("symbol").order("ex_date").order("subject").range(a, b) as unknown as Page<PayoutDate>),
  ]);
  return { entries: actionEntries(rows, payouts, from, to), asOf: newest(rows.map((r) => r.fetched_at)) };
}

async function ipos(from: string, to: string): Promise<Read> {
  const all = await getIpos();
  const entries = ipoEntries(all, from, to);
  const shown = new Set(entries.map((e) => e.href));
  return { entries, asOf: newest(all.filter((i) => shown.has(`/ipo/${encodeURIComponent(i.slug)}`)).map((i) => i.data_as_of)) };
}

/** From the last 120 days of IPOs: a few dozen rows. */
async function lockIns(from: string, to: string): Promise<Read> {
  const rows = await allPages<LockIn & { data_as_of: string | null }>((a, b) =>
    table("ipo_lock_ins").select("slug,name,issue_size_crore,half_free_on,rest_free_on,data_as_of").order("slug").range(a, b) as unknown as Page<LockIn & { data_as_of: string | null }>);
  return { entries: lockInEntries(rows, from, to), asOf: newest(rows.map((r) => r.data_as_of)) };
}

async function bonds(from: string, to: string): Promise<Read> {
  const rows = await allPages<MaturingBond & { updated_at: string }>((a, b) =>
    table("nse_bonds").select("symbol,kind,issuer,coupon,matures_on,updated_at").in("kind", ["government", "state", "treasury_bill"])
      .gte("matures_on", from).lte("matures_on", to).order("isin").range(a, b) as unknown as Page<MaturingBond & { updated_at: string }>);
  return { entries: bondEntries(rows, from, to), asOf: newest(rows.map((r) => r.updated_at)) };
}

async function mcx(from: string, to: string): Promise<Read> {
  const rows = await allPages<{ symbol: string; expiry: string; updated_at: string }>((a, b) =>
    table("mcx_contract_calendar").select("symbol,expiry,updated_at").gte("expiry", from).lte("expiry", to).order("expiry").order("symbol").range(a, b) as unknown as Page<{ symbol: string; expiry: string; updated_at: string }>);
  return { entries: mcxEntries(rows, from, to), asOf: newest(rows.map((r) => r.updated_at)) };
}

async function world(from: string, to: string): Promise<Read> {
  const rows = await resultsBetween(from, to);
  return { entries: worldEntries(rows, from, to), asOf: newest(rows.map((r) => r.as_of)) };
}

const READS: Record<SourceId, (from: string, to: string) => Promise<Read>> = { meetings, actions, ipos, lockIns, bonds, mcx, world };

export async function loadCalendar(today: string): Promise<CalendarData> {
  const to = addDays(today, WINDOW);
  const ids = Object.keys(READS) as SourceId[];
  const got = await Promise.allSettled(ids.map((id) => READS[id](today, to)));
  if (got.every((r) => r.status === "rejected")) throw new Error("No calendar source could be read");
  const read = got.flatMap((r, i) => (r.status === "fulfilled" ? [{ id: ids[i], ...r.value }] : []));
  return {
    entries: [...holidayEntries(today, to), ...economyEntries(today, to), ...expiryEntries(today, to), ...read.flatMap((r) => r.entries)],
    asOf: Object.fromEntries(read.flatMap((r) => (r.asOf ? [[r.id, r.asOf]] : []))),
    failed: ids.filter((_, i) => got[i].status === "rejected"),
  };
}
