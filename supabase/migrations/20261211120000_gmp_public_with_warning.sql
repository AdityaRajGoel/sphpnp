-- GMP is shown again for every issue, upcoming to listed, with a warning beside
-- each figure and a fuller notice on the IPO pages: unofficial, unregulated, not
-- from NSE/BSE or the issuer, not advice, and SEBI (press release 75/2026,
-- 23 Nov 2026) has cautioned investors against relying on it.
--
-- Reverts 20261128120000_gmp_listed_only.sql to the original policy from
-- 20260909000000_ipo_data.sql: anonymous readers (the website's anon key,
-- fetch-ipos and the MCP reader) see every snapshot. Writes stay service-role
-- only; the table remains append-only.

drop policy if exists "Listed IPOs' GMP snapshots are publicly readable" on public.ipo_gmp_snapshots;
drop policy if exists "IPO GMP snapshots are publicly readable" on public.ipo_gmp_snapshots;

create policy "IPO GMP snapshots are publicly readable"
  on public.ipo_gmp_snapshots for select using (true);
