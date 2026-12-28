-- REITs and InvITs on NSE. Their units trade in series RR and IV, which eq_eod leaves out, and they
-- pay out several times a year in parts (interest, dividend, capital handed back) that NSE's
-- corporate actions list one by one. Written by sync-market-data {"dataset":"trusts"}.
create table if not exists public.nse_trusts (
  symbol text primary key,
  kind text not null check (kind in ('reit', 'invit')),
  name text not null,
  isin text,
  face_value numeric,
  updated_at timestamptz not null default now()
);

create table if not exists public.nse_trust_prices (
  symbol text not null,
  trade_date date not null,
  prev_close numeric, high numeric, low numeric,
  close numeric not null check (close > 0),
  volume numeric, turnover_lacs numeric, trades integer, deliv_pct numeric,
  primary key (symbol, trade_date)
);

create table if not exists public.nse_trust_payouts (
  symbol text not null,
  ex_date date not null,
  subject text not null,
  record_date date,
  amount numeric not null check (amount > 0),
  interest numeric, dividend numeric, capital numeric, other numeric,
  primary key (symbol, ex_date, subject)
);

alter table public.nse_trusts enable row level security;
alter table public.nse_trust_prices enable row level security;
alter table public.nse_trust_payouts enable row level security;
drop policy if exists "nse_trusts public read" on public.nse_trusts;
create policy "nse_trusts public read" on public.nse_trusts for select using (true);
drop policy if exists "nse_trust_prices public read" on public.nse_trust_prices;
create policy "nse_trust_prices public read" on public.nse_trust_prices for select using (true);
drop policy if exists "nse_trust_payouts public read" on public.nse_trust_payouts;
create policy "nse_trust_payouts public read" on public.nse_trust_payouts for select using (true);

-- One row per trust that has traded: its latest price, its year, and what it paid in that year.
create or replace view public.trust_overview with (security_invoker = true) as
select t.symbol, t.kind, t.name, t.isin, t.face_value,
  p.trade_date as as_of, p.close as price, p.volume, p.turnover_lacs, p.deliv_pct,
  round((p.close / nullif(p.prev_close, 0) - 1) * 100, 2) as change_pct,
  y.high_52, y.low_52, y.first_day,
  (select b.close from public.nse_trust_prices b where b.symbol = t.symbol and b.trade_date <= p.trade_date - 365 order by b.trade_date desc limit 1) as price_1y,
  coalesce(d.paid, 0) as paid_1y, coalesce(d.times, 0) as payouts_1y, d.interest as interest_1y, d.dividend as dividend_1y, d.capital as capital_1y, d.other as other_1y,
  l.ex_date as last_ex_date, l.amount as last_amount
from public.nse_trusts t
cross join lateral (select * from public.nse_trust_prices x where x.symbol = t.symbol order by x.trade_date desc limit 1) p
left join lateral (
  select max(x.high) as high_52, min(x.low) as low_52, min(x.trade_date) as first_day
  from public.nse_trust_prices x where x.symbol = t.symbol and x.trade_date > p.trade_date - 365
) y on true
left join lateral (
  -- A part is given only when every payout of the year says what it was made of.
  select sum(x.amount) as paid, count(distinct x.ex_date) as times,
    case when bool_and(x.interest is not null) then sum(x.interest) end as interest,
    case when bool_and(x.interest is not null) then sum(x.dividend) end as dividend,
    case when bool_and(x.interest is not null) then sum(x.capital) end as capital,
    case when bool_and(x.interest is not null) then sum(x.other) end as other
  from public.nse_trust_payouts x where x.symbol = t.symbol and x.ex_date > p.trade_date - 365 and x.ex_date <= p.trade_date
) d on true
left join lateral (
  select x.ex_date, sum(x.amount) as amount from public.nse_trust_payouts x where x.symbol = t.symbol group by x.ex_date order by x.ex_date desc limit 1
) l on true;

grant select on public.nse_trusts, public.nse_trust_prices, public.nse_trust_payouts, public.trust_overview to anon, authenticated;
grant all on public.nse_trusts, public.nse_trust_prices, public.nse_trust_payouts to service_role;
