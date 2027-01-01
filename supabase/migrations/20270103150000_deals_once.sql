-- NSE puts a large block deal in its bulk list as well, so 142 deals (57,000 crore) were counted and listed twice:
-- Tobacco Manufacturers (India) read 9,808 crore traded, not 4,904. deals_once keeps such a deal once, as the block
-- deal; the two lists on their own are still whole in deal_history. Both records of a deal share the rest of the key.
create or replace view public.deals_once with (security_invoker = true) as
select d.*
from public.deal_history d
where d.kind <> 'bulk'
  or not exists (select 1 from public.deal_history b where b.kind = 'block' and b.deal_key = replace(d.deal_key, '|bulk|', '|block|'));
revoke all on public.deals_once from public, anon, authenticated;
grant select on public.deals_once to anon, authenticated, service_role;

-- The investor pages and their ranking read this view. Same columns as 20261212180000_deal_parties.sql.
create or replace view public.deal_party_deals as
select public.deal_party_key(client) as party_key,
       deal_key, trade_date, kind, symbol, company, client, side, quantity, price
from public.deal_history d
where kind in ('bulk', 'block') and client is not null and public.deal_party_key(client) is not null
  and (kind <> 'bulk' or not exists (select 1 from public.deal_history b where b.kind = 'block' and b.deal_key = replace(d.deal_key, '|bulk|', '|block|')));

-- The daily market page's list and counts of deals (20261230130000_daily_editions.sql), otherwise unchanged.
do $$
declare f record; n integer := 0;
begin
  for f in select p.oid, pg_get_functiondef(p.oid) as body from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname like 'daily_edition%' and p.prokind = 'f' and p.prosrc like '%from deal_history where trade_date = p_day%'
  loop
    execute replace(f.body, 'from deal_history where trade_date = p_day', 'from deals_once where trade_date = p_day');
    n := n + 1;
  end loop;
  raise notice 'daily edition functions changed: %', n;
end $$;
