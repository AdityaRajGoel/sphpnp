-- NSE's feeds stamp items with an Indian clock and no offset. They were stored as if that were UTC, so every
-- NSE announcement showed five and a half hours late, evening ones on the next day. The functions now read the
-- clock as Indian time (_shared/nse-announcements.ts); this moves the rows already stored.
-- The comment on each column marks it as done, so that running this again changes nothing.
do $$
declare
  t text;
begin
  foreach t in array array['nse_announcements', 'nse_result_filings', 'nse_corporate_actions'] loop
    if coalesce((
      select col_description(a.attrelid, a.attnum) from pg_attribute a
      where a.attrelid = ('public.' || t)::regclass and a.attname = 'published_at'
    ), '') not like 'True instant%' then
      execute format('update public.%I set published_at = published_at - interval ''5 hours 30 minutes'' where published_at is not null', t);
      execute format('comment on column public.%I.published_at is %L', t, 'True instant: NSE''s Indian clock, converted. Older rows were moved on 29 Dec 2026.');
    end if;
  end loop;
end $$;
