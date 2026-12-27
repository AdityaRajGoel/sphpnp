// Reading and writing for the sync functions that work in steps (sync-world, sync-sec).
import type { createClient } from "npm:@supabase/supabase-js@2";
import { upsertWithRetry } from "./db-retry.ts";
import type { SyncObservation } from "./observation.ts";
import { chunks } from "./yahoo-batch.ts";

export type Db = ReturnType<typeof createClient>;
export type Outcome = { written: number; failed: string[]; wrapped?: boolean; blocked?: boolean };

const ROWS_PER_WRITE = 100;
const ROWS_PER_READ = 1000;

/** Upserts in batches; returns the errors, already retried. */
export async function store(db: Db, table: string, rows: object[], onConflict: string, observation: SyncObservation): Promise<string[]> {
  const errors: string[] = [];
  for (const batch of chunks(rows, ROWS_PER_WRITE)) {
    const failure = await upsertWithRetry(() => db.from(table).upsert(batch as never, { onConflict }), table);
    if (failure) errors.push(`${table}: ${failure}`);
    else observation.recordWrite(table, batch.length);
  }
  return errors;
}

/** Every row of a query: PostgREST cuts an answer at 1,000 without saying so. Throws, because half a list would look like delistings. */
export async function allPages<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += ROWS_PER_READ) {
    const { data, error } = await page(from, from + ROWS_PER_READ - 1);
    if (error) throw new Error(error.message);
    const batch = (data ?? []) as T[];
    rows.push(...batch);
    if (batch.length < ROWS_PER_READ) return rows;
  }
}
