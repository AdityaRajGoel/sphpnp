-- Economy hub: RBI policy rates, FBIL reference rates, T-bill curve and MIBOR, and the
-- regulatory updates feed (RBI, SEBI, NSE). Public read, service-role writes; every key is idempotent.

-- RBI policy rates, one row per day a rate or reserve ratio took effect: each MPC decision
-- (event 'mpc', holds included, so the meeting dates are all there) and each CRR step
-- (event 'crr'). Every row carries the full state in force from that date.
--
-- Seeded from RBI's own Monetary Policy Committee resolutions and statements (source_url on
-- each row), February 2023 to December 2026, read from rbi.org.in on 2026-12-11. SLR is 18.00
-- throughout; that is RBI's current figure (rbi.org.in home page) and no change to it appears
-- in the statements read. SDF, MSF and Bank Rate follow the repo rate by the standing corridor
-- (repo - 0.25, repo + 0.25, repo + 0.25) and every resolution above states the same figures.
--
-- ponytail: new rows are a reviewed manual insert after each MPC meeting (there are six a
-- year). sync-economy only logs the "Monetary Policy Statement" release into regulatory_updates
-- so a stale table is noticed (see freshness.sh); automating the rate parse is not worth the
-- risk of a misread decision going straight onto a public page.
create table if not exists public.rbi_policy_rates (
  effective_date date primary key,
  event          text not null check (event in ('mpc', 'crr')),
  decision       text check (decision in ('hike', 'cut', 'hold')),
  repo_rate      numeric not null,
  sdf_rate       numeric not null,
  msf_rate       numeric not null,
  bank_rate      numeric not null,
  crr            numeric not null,
  slr            numeric not null,
  stance         text,
  mpc_meeting    text,
  source_url     text not null
);

-- INR per `per_units` of the currency, as FBIL fixes it and RBI publishes it each day
-- (USD, EUR, GBP per 1; JPY per 100).
create table if not exists public.rbi_reference_rates (
  rate_date  date not null,
  currency   text not null check (currency in ('USD', 'EUR', 'GBP', 'JPY')),
  per_units  integer not null,
  rate       numeric not null,
  fetched_at timestamptz not null default now(),
  primary key (currency, rate_date)
);

-- FBIL's Treasury-bill curve (one row per tenor per publication day; the feed carries the
-- latest two days) and MIBOR (overnight, and term 1 and 3 months), from fbil.org.in's JSON.
create table if not exists public.fbil_tbill_curve (
  as_of      date not null,
  tenor      text not null,
  tenor_days integer not null,
  rate       numeric not null,
  fetched_at timestamptz not null default now(),
  primary key (as_of, tenor)
);

create table if not exists public.fbil_mibor (
  benchmark  text not null check (benchmark in ('overnight', '1m', '3m')),
  rate_date  date not null,
  rate       numeric not null,
  fetched_at timestamptz not null default now(),
  primary key (benchmark, rate_date)
);

create table if not exists public.regulatory_updates (
  source       text not null check (source in ('rbi', 'sebi', 'nse')),
  url          text not null,
  title        text not null,
  category     text not null,
  published_at timestamptz not null,
  fetched_at   timestamptz not null default now(),
  primary key (source, url)
);
create index if not exists regulatory_updates_published_idx on public.regulatory_updates (published_at desc);

alter table public.rbi_policy_rates enable row level security;
alter table public.rbi_reference_rates enable row level security;
alter table public.regulatory_updates enable row level security;
alter table public.fbil_tbill_curve enable row level security;
alter table public.fbil_mibor enable row level security;
drop policy if exists "rbi_policy_rates public read" on public.rbi_policy_rates;
create policy "rbi_policy_rates public read" on public.rbi_policy_rates for select using (true);
drop policy if exists "rbi_reference_rates public read" on public.rbi_reference_rates;
create policy "rbi_reference_rates public read" on public.rbi_reference_rates for select using (true);
drop policy if exists "fbil_tbill_curve public read" on public.fbil_tbill_curve;
create policy "fbil_tbill_curve public read" on public.fbil_tbill_curve for select using (true);
drop policy if exists "fbil_mibor public read" on public.fbil_mibor;
create policy "fbil_mibor public read" on public.fbil_mibor for select using (true);
drop policy if exists "regulatory_updates public read" on public.regulatory_updates;
create policy "regulatory_updates public read" on public.regulatory_updates for select using (true);

insert into public.rbi_policy_rates (effective_date, event, decision, repo_rate, sdf_rate, msf_rate, bank_rate, crr, slr, stance, mpc_meeting, source_url) values
  ('2023-02-08', 'mpc', 'hike', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'February 6-8, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=55178'),
  ('2023-04-06', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'April 3, 5 and 6, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=55472'),
  ('2023-06-08', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'June 6-8, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=55814'),
  ('2023-08-10', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'August 8-10, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=56173'),
  ('2023-10-06', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'October 4-6, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=56502'),
  ('2023-12-08', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'December 6-8, 2023', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=56888'),
  ('2024-02-08', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'February 6-8, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57275'),
  ('2024-04-05', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'April 3-5, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=57637'),
  ('2024-06-07', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'June 5-7, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=58050'),
  ('2024-08-08', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'withdrawal of accommodation', 'August 6-8, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=58447'),
  ('2024-10-09', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'neutral', 'October 7-9, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=58850'),
  ('2024-12-06', 'mpc', 'hold', 6.50, 6.25, 6.75, 6.75, 4.50, 18.00, 'neutral', 'December 4-6, 2024', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59244'),
  ('2024-12-14', 'crr', null, 6.50, 6.25, 6.75, 6.75, 4.25, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59245'),
  ('2024-12-28', 'crr', null, 6.50, 6.25, 6.75, 6.75, 4.00, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59245'),
  ('2025-02-07', 'mpc', 'cut', 6.25, 6.00, 6.50, 6.50, 4.00, 18.00, 'neutral', 'February 5-7, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=59692'),
  ('2025-04-09', 'mpc', 'cut', 6.00, 5.75, 6.25, 6.25, 4.00, 18.00, 'accommodative', 'April 7-9, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60176'),
  ('2025-06-06', 'mpc', 'cut', 5.50, 5.25, 5.75, 5.75, 4.00, 18.00, 'neutral', 'June 4-6, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60604'),
  ('2025-08-06', 'mpc', 'hold', 5.50, 5.25, 5.75, 5.75, 4.00, 18.00, 'neutral', 'August 4-6, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60957'),
  ('2025-09-06', 'crr', null, 5.50, 5.25, 5.75, 5.75, 3.75, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60605'),
  ('2025-10-01', 'mpc', 'hold', 5.50, 5.25, 5.75, 5.75, 3.75, 18.00, 'neutral', 'September 29 - October 1, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=61332'),
  ('2025-10-04', 'crr', null, 5.50, 5.25, 5.75, 5.75, 3.50, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60605'),
  ('2025-11-01', 'crr', null, 5.50, 5.25, 5.75, 5.75, 3.25, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60605'),
  ('2025-11-29', 'crr', null, 5.50, 5.25, 5.75, 5.75, 3.00, 18.00, 'neutral', null, 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=60605'),
  ('2025-12-05', 'mpc', 'cut', 5.25, 5.00, 5.50, 5.50, 3.00, 18.00, 'neutral', 'December 3-5, 2025', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=61749'),
  ('2026-02-06', 'mpc', 'hold', 5.25, 5.00, 5.50, 5.50, 3.00, 18.00, 'neutral', 'February 4-6, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62169'),
  ('2026-04-08', 'mpc', 'hold', 5.25, 5.00, 5.50, 5.50, 3.00, 18.00, 'neutral', 'April 6-8, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62514'),
  ('2026-06-05', 'mpc', 'hold', 5.25, 5.00, 5.50, 5.50, 3.00, 18.00, 'neutral', 'June 3-5, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=62863'),
  ('2026-08-05', 'mpc', 'hold', 5.25, 5.00, 5.50, 5.50, 3.00, 18.00, 'neutral', 'August 3-5, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=63287'),
  ('2026-10-07', 'mpc', 'hike', 5.50, 5.25, 5.75, 5.75, 3.00, 18.00, 'calibrated tightening', 'October 5-7, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=63742'),
  ('2026-12-04', 'mpc', 'hike', 6.00, 5.75, 6.25, 6.25, 3.00, 18.00, 'calibrated tightening', 'December 2-4, 2026', 'https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=64116')
on conflict (effective_date) do nothing;
