-- Shares lent and borrowed through the exchange (NSE's SLBM file), 90 days of it: one row for each
-- stock, day and day the shares go back. value, high and low are fees in rupees. Written by sync-nse-extras.
create table if not exists nse_share_lending (
  symbol     text not null,
  as_of      date not null,
  returns_on date not null,
  shares     numeric not null,
  value      numeric not null,
  high       numeric not null,
  low        numeric not null,
  deals      integer not null,
  primary key (symbol, as_of, returns_on)
);
create index if not exists nse_share_lending_day on nse_share_lending (as_of);

-- The least a buyer must put up for each share (NSE Clearing's C_VAR1 file), as percentages of the
-- price: the newest day only, one row a stock. Written by sync-nse-extras.
create table if not exists nse_margin_rates (
  symbol      text primary key,
  as_of       date not null,
  series      text not null,
  var_pct     numeric not null,
  extreme_pct numeric not null,
  extra_pct   numeric not null,
  total_pct   numeric not null
);
create index if not exists nse_margin_rates_day on nse_margin_rates (as_of);

alter table nse_share_lending enable row level security;
drop policy if exists "Public can view NSE share lending" on nse_share_lending;
create policy "Public can view NSE share lending" on nse_share_lending for select using (true);
revoke all on nse_share_lending from anon, authenticated;
grant select on nse_share_lending to anon, authenticated;

alter table nse_margin_rates enable row level security;
drop policy if exists "Public can view NSE margin rates" on nse_margin_rates;
create policy "Public can view NSE margin rates" on nse_margin_rates for select using (true);
revoke all on nse_margin_rates from anon, authenticated;
grant select on nse_margin_rates to anon, authenticated;
