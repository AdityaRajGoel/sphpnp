-- Who each day's MCX trading came from, per commodity, from MCX's own split of the traded value:
-- brokers' own accounts and clients (together the whole), and the part placed by algorithms.
-- Written by sync-mcx from scripts/host-mcx.mts.
create table if not exists public.mcx_traders_daily (
  trade_date date not null,
  symbol text not null,
  value_crore numeric not null,
  own_pct numeric not null,
  client_pct numeric not null,
  algo_pct numeric not null,
  updated_at timestamptz not null default now(),
  primary key (trade_date, symbol)
);

alter table public.mcx_traders_daily enable row level security;
drop policy if exists "mcx_traders_daily public read" on public.mcx_traders_daily;
create policy "mcx_traders_daily public read" on public.mcx_traders_daily for select using (true);
revoke all on public.mcx_traders_daily from anon, authenticated;
grant select on public.mcx_traders_daily to anon, authenticated;
