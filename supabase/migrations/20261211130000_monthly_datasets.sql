-- Four official monthly datasets, filled by the sync-monthly-data function from
-- scripts/host-monthly-data.mts (jobs/host-monthly.sh). All reads are public.

-- AMFI monthly report: one row per scheme category (and sub-total) per month.
-- part is open/close/interval ('' for grand totals); section is AMFI's heading
-- (Debt/Equity/Hybrid..., renamed in Oct 2025); grp is our stable bucket for open-ended categories.
create table if not exists public.amfi_mf_monthly (
  month date not null,
  part text not null default '',
  section text not null default '',
  category text not null,
  kind text not null check (kind in ('category', 'subtotal', 'total')),
  grp text check (grp in ('Equity', 'Debt', 'Hybrid', 'Solution', 'Passive', 'Other')),
  schemes integer, folios bigint,
  mobilised_cr numeric, redeemed_cr numeric, net_cr numeric, aum_cr numeric, avg_aum_cr numeric,
  fetched_at timestamptz not null default now(),
  primary key (month, part, section, category)
);

-- AMFI SIP page: contributions for every month, account counts (lakh) for the current financial year.
create table if not exists public.amfi_sip_monthly (
  month date primary key,
  contribution_cr numeric,
  outstanding_accounts_lakh numeric, new_sips_lakh numeric, discontinued_lakh numeric, contributing_accounts_lakh numeric,
  sip_aum_cr numeric,
  fetched_at timestamptz not null default now()
);

-- NSDL monthly FPI net investment by asset class (INR crore); partial = the month is still running.
create table if not exists public.fpi_monthly (
  month date primary key,
  partial boolean not null default false,
  equity_cr numeric, debt_general_cr numeric, debt_vrr_cr numeric, debt_far_cr numeric, hybrid_cr numeric,
  mf_equity_cr numeric, mf_debt_cr numeric, mf_hybrid_cr numeric, mf_solution_cr numeric, mf_other_cr numeric,
  aif_cr numeric, total_cr numeric,
  fetched_at timestamptz not null default now()
);

-- Demat (investor) accounts a depository reports as of a date. CDSL only: NSDL's site times out from our host.
create table if not exists public.depository_accounts (
  depository text not null,
  as_of date not null,
  accounts bigint not null,
  fetched_at timestamptz not null default now(),
  primary key (depository, as_of)
);

do $$
declare t text;
begin
  foreach t in array array['amfi_mf_monthly', 'amfi_sip_monthly', 'fpi_monthly', 'depository_accounts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s public read" on public.%I', t, t);
    execute format('create policy "%s public read" on public.%I for select using (true)', t, t);
  end loop;
end $$;
