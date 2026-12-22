-- Security review, 22 Dec 2026: the public anon key could write where the site never does.
--
-- Supabase's default grants give anon INSERT, UPDATE, DELETE and TRUNCATE on every new table
-- and view. Row Level Security stops that on tables, but deal_party_deals is a simple view
-- that runs with its owner's rights, so writes through it reached deal_history without any
-- policy being checked.
--
-- The site writes one table with the anon key: page_analytics (src/hooks/usePageTracking.ts).
-- Syncs use the service role; the banner manager signs in as authenticated.
begin;

revoke insert, update, delete, truncate on all tables in schema public from anon;
grant insert on public.page_analytics to anon;

-- Nobody writes through views: every one of them is a read model.
do $$
declare v record;
begin
  for v in select table_name from information_schema.views where table_schema = 'public' loop
    execute format('revoke insert, update, delete, truncate on public.%I from authenticated', v.table_name);
  end loop;
end $$;

-- Tables and views created by later migrations start read-only for anon.
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon;

commit;

-- Check after applying (expect one row, page_analytics / INSERT):
--   select table_name, privilege_type from information_schema.role_table_grants
--   where grantee = 'anon' and table_schema = 'public' and privilege_type <> 'SELECT'
--     and privilege_type not in ('REFERENCES', 'TRIGGER');
