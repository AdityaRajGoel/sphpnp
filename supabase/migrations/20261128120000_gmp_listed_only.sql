-- SEBI press release 75/2026 (23 Nov 2026) advises registered intermediaries
-- and market participants not to publish the grey market premium of upcoming
-- IPOs. Snapshots keep being collected: the sync writes with the service role,
-- which bypasses RLS. Anonymous readers - the anon key in the website bundle,
-- fetch-ipos (which reads with it) and the MCP reader (which inherits anon) -
-- see an issue's GMP only once it has listed, and not on listing day itself.
-- The stored status can trail the calendar by a sync; that errs on withholding.

drop policy if exists "IPO GMP snapshots are publicly readable" on public.ipo_gmp_snapshots;

create policy "Listed IPOs' GMP snapshots are publicly readable"
  on public.ipo_gmp_snapshots for select
  using (exists (
    select 1 from public.ipos i
    where i.id = ipo_gmp_snapshots.ipo_id
      and i.status = 'listed'
      and (i.listing_date is null or i.listing_date < (now() at time zone 'Asia/Kolkata')::date)
  ));
