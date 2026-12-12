-- More of what MCX publishes (supabase/functions/_shared/mcx-extras.ts, written by
-- sync-mcx from scripts/host-mcx.mts): commodity options end of day with open interest,
-- spot prices, the iCOMDEX indices, and the futures expiry / delivery calendar.
-- All idempotent upserts on their natural key; public read.

-- Option strikes that traded or hold open interest, from the date-wise bhavcopy.
-- volume and oi are in lots, value_lacs in lakhs of rupees.
create table if not exists public.mcx_options_daily (
  trade_date date not null,
  symbol text not null,
  expiry date not null,
  option_type text not null check (option_type in ('CE', 'PE')),
  strike numeric not null,
  open numeric, high numeric, low numeric,
  close numeric not null,
  prev_close numeric,
  volume bigint not null default 0,
  oi bigint not null default 0,
  value_lacs numeric,
  updated_at timestamptz not null default now(),
  primary key (trade_date, symbol, expiry, option_type, strike)
);
create index if not exists mcx_options_daily_symbol_date on public.mcx_options_daily (symbol, trade_date desc);

-- Exchange spot price per commodity and polling centre; the day's last reading is kept.
create table if not exists public.mcx_spot_daily (
  trade_date date not null,
  symbol text not null,
  location text not null,
  unit text not null default '',
  price numeric not null,
  change_pct numeric,
  quoted_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (trade_date, symbol, location)
);
create index if not exists mcx_spot_daily_symbol_date on public.mcx_spot_daily (symbol, trade_date desc);

-- MCX iCOMDEX family, one row per index per day (the last reading of the day).
create table if not exists public.mcx_index_daily (
  trade_date date not null,
  code text not null,
  name text not null,
  ltp numeric not null,
  open numeric, high numeric, low numeric,
  prev_close numeric,
  net_change numeric,
  change_pct numeric,
  updated_at timestamptz not null default now(),
  primary key (trade_date, code)
);
create index if not exists mcx_index_daily_code_date on public.mcx_index_daily (code, trade_date desc);

-- Listed futures contracts: expiry, when trading began, and the tender (delivery) window.
create table if not exists public.mcx_contract_calendar (
  symbol text not null,
  expiry date not null,
  contract_month date not null,
  listed_from date not null,
  tender_from date,
  tender_to date,
  updated_at timestamptz not null default now(),
  primary key (symbol, expiry)
);

do $$
declare t text;
begin
  foreach t in array array['mcx_options_daily', 'mcx_spot_daily', 'mcx_index_daily', 'mcx_contract_calendar'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s public read" on public.%I', t, t);
    execute format('create policy "%s public read" on public.%I for select using (true)', t, t);
  end loop;
end $$;

-- Put/call ratio by open interest: per commodity and expiry on the latest option day,
-- and per commodity per day across all expiries (its history).
create or replace view public.mcx_pcr_latest with (security_invoker = true) as
select symbol, expiry, trade_date,
  sum(oi) filter (where option_type = 'PE') as put_oi,
  sum(oi) filter (where option_type = 'CE') as call_oi,
  sum(volume) filter (where option_type = 'PE') as put_volume,
  sum(volume) filter (where option_type = 'CE') as call_volume,
  round(sum(oi) filter (where option_type = 'PE')::numeric / nullif(sum(oi) filter (where option_type = 'CE'), 0), 2) as pcr
from public.mcx_options_daily
where trade_date = (select max(trade_date) from public.mcx_options_daily)
group by symbol, expiry, trade_date;

create or replace view public.mcx_pcr_daily with (security_invoker = true) as
select symbol, trade_date,
  sum(oi) filter (where option_type = 'PE') as put_oi,
  sum(oi) filter (where option_type = 'CE') as call_oi,
  round(sum(oi) filter (where option_type = 'PE')::numeric / nullif(sum(oi) filter (where option_type = 'CE'), 0), 2) as pcr
from public.mcx_options_daily
where expiry >= trade_date
group by symbol, trade_date;

-- Open-interest history of a commodity's futures: total open interest and volume of all
-- contracts per day, one JSON array [[date, oi, volume], ...] (clear of the 1,000-row cap).
create or replace function public.mcx_oi_series(p_symbol text, p_since date default date '2012-01-01')
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_array(trade_date, oi, volume) order by trade_date), '[]'::jsonb)
  from (
    select trade_date, sum(oi) as oi, sum(volume) as volume
    from public.mcx_futures_daily
    where symbol = upper(p_symbol) and trade_date >= p_since
    group by trade_date
  ) d;
$$;

grant select on public.mcx_pcr_latest, public.mcx_pcr_daily to anon, authenticated;
grant execute on function public.mcx_oi_series(text, date) to anon, authenticated;
