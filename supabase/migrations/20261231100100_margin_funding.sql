-- Shares bought with money a broker lent (NSE's margin trading facility file, a day behind),
-- 90 days of it. Amounts are in Rs lakh, as published. Written by sync-nse-extras.
create table if not exists nse_margin_funding (
  symbol text not null,
  as_of  date not null,
  shares numeric not null,
  amount numeric not null,
  primary key (symbol, as_of)
);
create index if not exists nse_margin_funding_day on nse_margin_funding (as_of);

-- The file's own market-wide totals. A day has a row here only once its stocks are all stored.
create table if not exists nse_margin_funding_totals (
  as_of      date primary key,
  opening    numeric not null,
  fresh      numeric not null,
  liquidated numeric not null,
  closing    numeric not null,
  stocks     integer not null
);

alter table nse_margin_funding enable row level security;
drop policy if exists "Public can view NSE margin funding" on nse_margin_funding;
create policy "Public can view NSE margin funding" on nse_margin_funding for select using (true);
revoke all on nse_margin_funding from anon, authenticated;
grant select on nse_margin_funding to anon, authenticated;

alter table nse_margin_funding_totals enable row level security;
drop policy if exists "Public can view NSE margin funding totals" on nse_margin_funding_totals;
create policy "Public can view NSE margin funding totals" on nse_margin_funding_totals for select using (true);
revoke all on nse_margin_funding_totals from anon, authenticated;
grant select on nse_margin_funding_totals to anon, authenticated;
