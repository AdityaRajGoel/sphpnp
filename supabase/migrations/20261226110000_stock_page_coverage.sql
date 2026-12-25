-- Which NSE stocks get a page of their own, and where a renamed one's old address leads.
--
-- Search Console (25 Dec 2026) listed 516 pages left out for "noindex". Some were real:
--   * a small SME stock can go weeks without a trade, so the 14-day rule made its page
--     appear and vanish. The SME boards now get 60 days; a main-board stock with no trade
--     in 14 days is suspended, renamed or delisted;
--   * rights entitlements ("OLAELEC-RE") trade for a few days, then go: no page;
--   * a renamed stock keeps its ISIN, and its old symbol answered with an empty page.

-- Old symbol -> the symbol the same ISIN trades under now.
create or replace function public.renamed_stock_symbols()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with traded as (
    select s.symbol, s.isin,
           (select max(e.trade_date) from public.eq_eod e where e.symbol = s.symbol and e.exchange = 'NSE') as last_trade
    from public.nse_securities s
    where s.isin in (select isin from public.nse_securities where isin is not null group by isin having count(*) > 1)
  ),
  latest as (
    select distinct on (isin) isin, symbol, last_trade
    from traded
    where last_trade is not null
    order by isin, last_trade desc, symbol
  )
  select coalesce(jsonb_object_agg(t.symbol, l.symbol), '{}'::jsonb)
  from traded t
  join latest l on l.isin = t.isin
  where t.symbol <> l.symbol
    and (t.last_trade is null or t.last_trade < l.last_trade);
$$;

grant execute on function public.renamed_stock_symbols() to anon, authenticated;

create or replace function public.lite_stock_symbols()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with latest as (select max(trade_date) as day from public.eq_eod where exchange = 'NSE')
  select coalesce(jsonb_agg(s.symbol order by s.symbol), '[]'::jsonb)
  from public.nse_securities s
  cross join latest
  where exists (
          select 1 from public.eq_eod e
          where e.symbol = s.symbol and e.exchange = 'NSE'
            and e.trade_date >= latest.day - case when s.board = 'sme' then 60 else 14 end
        )
    and s.symbol !~ '-RE[0-9]*$'
    and not (select public.renamed_stock_symbols()) ? s.symbol
    and not exists (select 1 from public.screener_stocks q where q.symbol = s.symbol);
$$;

grant execute on function public.lite_stock_symbols() to anon, authenticated;
