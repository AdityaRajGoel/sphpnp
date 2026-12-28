-- One page per mutual fund (/mutual-funds/<slug>). AMFI lists a scheme code per plan, all
-- under the fund's name; sync-mf-schemes now stores the address made from that name
-- (_shared/mf-funds.ts) and the normalised SEBI category (_shared/mf-category.ts), so a
-- fund's page reads its own few rows and its category's, not all 3,700.
alter table public.mf_schemes
  add column if not exists slug text,
  add column if not exists fund_group text,
  add column if not exists fund_category text;

create index if not exists mf_schemes_slug_idx on public.mf_schemes (slug);
create index if not exists mf_schemes_fund_category_idx on public.mf_schemes (fund_category, plan);
