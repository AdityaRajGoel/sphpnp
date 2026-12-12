-- Currency derivatives (NSE CD bhavcopy) and F&O volatility (NSE FOVOLT), both public read,
-- service-role writes, idempotent on their keys. Filled by sync-market-data
-- (datasets cd_derivatives and fo_volatility).

-- One row per currency future contract per day. Turnover is in rupee lakh.
create table if not exists public.cd_futures_daily (
  trade_date    date not null,
  symbol        text not null,
  expiry        date not null,
  close         numeric,
  prev_close    numeric,
  settle        numeric,
  underlying    numeric,
  oi            numeric not null default 0,
  oi_change     numeric not null default 0,
  volume        numeric not null default 0,
  turnover_lakh numeric not null default 0,
  trades        numeric not null default 0,
  primary key (trade_date, symbol, expiry)
);

-- Options summed over every strike and expiry of a pair.
create table if not exists public.cd_options_daily (
  trade_date  date not null,
  symbol      text not null,
  call_oi     numeric not null default 0,
  put_oi      numeric not null default 0,
  call_volume numeric not null default 0,
  put_volume  numeric not null default 0,
  pcr         numeric,
  primary key (trade_date, symbol)
);

-- NSE's volatility estimate per F&O underlying (indices and stocks); fractions, not per cent.
create table if not exists public.fo_volatility_daily (
  trade_date date not null,
  symbol     text not null,
  close      numeric,
  daily_vol  numeric not null,
  annual_vol numeric not null,
  primary key (trade_date, symbol)
);
create index if not exists fo_volatility_daily_symbol_idx on public.fo_volatility_daily (symbol, trade_date desc);

do $$
declare t text;
begin
  foreach t in array array['cd_futures_daily', 'cd_options_daily', 'fo_volatility_daily']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s public read" on public.%I', t, t);
    execute format('create policy "%s public read" on public.%I for select using (true)', t, t);
  end loop;
end $$;
