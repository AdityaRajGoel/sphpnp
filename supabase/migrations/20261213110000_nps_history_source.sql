-- NPS NAV history backfilled from NPS Trust's NAV comparison chart. That series
-- is cumulative % change rounded to 0.01%, so a NAV rebuilt from it is within
-- about 0.005% of the published one. source tells them apart: 'daily' rows are
-- as published in the daily NAV file and always win over 'chart' rows.
alter table public.nps_navs
  add column if not exists source text not null default 'daily' check (source in ('daily', 'chart'));
