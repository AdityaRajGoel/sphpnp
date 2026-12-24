-- Pentest, 22 Dec 2026: the signed-in half of 20261222180000_revoke_anon_writes.sql.
--
-- `authenticated` still held INSERT, UPDATE, DELETE and TRUNCATE on 104 tables. Row Level
-- Security stops the first three, but it does not apply to TRUNCATE. The REST API has no way to
-- send a TRUNCATE, so this was a second lock missing rather than an open door.
--
-- Each write grant below matches a policy that already exists, so nothing that works today
-- stops working. REFERENCES, TRIGGER and MAINTAIN go too, for both public roles: they are for
-- owners and migrations.
begin;

revoke insert, update, delete, truncate, references, trigger, maintain
  on all tables in schema public from authenticated;
revoke truncate, references, trigger, maintain
  on all tables in schema public from anon;

-- The site admin (is_admin() policies, 20260915220000). The banner manager uses the first.
grant insert, update, delete
  on public.banner_messages, public.corporate_actions, public.market_flows to authenticated;
-- A signed-in visitor's own profile row, and page views while signed in.
grant insert, update on public.profiles to authenticated;
grant insert on public.page_analytics to authenticated;

-- Tables created by later migrations start read-only for both roles.
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger, maintain on tables from anon, authenticated;

-- sync_cursors showed job names and backfill dates to anyone. 20260807010000 opened it because
-- "no policy" answers with an empty list, which was once misread as "the job never ran". Taking
-- the SELECT grant away answers "permission denied" instead, so that mistake cannot come back.
drop policy if exists "Anyone can view sync cursors" on public.sync_cursors;
revoke select on public.sync_cursors from anon, authenticated;
comment on table public.sync_cursors is
  'Service role only (20261222220000). anon/authenticated hold no SELECT grant, so a read fails '
  'with "permission denied" rather than returning an empty list. Public sync status is in '
  'sync_observations.';

commit;

-- Check after applying (expect 13 rows: banner_messages, corporate_actions and market_flows x3,
-- profiles x2, page_analytics x2):
--   select c.relname, a.grantee::regrole, a.privilege_type
--   from pg_class c, lateral aclexplode(c.relacl) a
--   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
--     and a.grantee in ('anon'::regrole, 'authenticated'::regrole) and a.privilege_type <> 'SELECT'
--   order by 1, 2, 3;
