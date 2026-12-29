-- A third kind of record for the unlisted company pages (sync-unlisted-registers, scripts/unlisted-reports.mts):
--   annual-report  the newest annual report on the company's own site, and what it says about business
--                  abroad, large customers and research: { fiscal_year, foreign, regions, customers, research }
--                  (ReportFacts in _shared/annual-report.ts). source_url is the report itself.
alter table unlisted_registers drop constraint if exists unlisted_registers_source_check;
alter table unlisted_registers add constraint unlisted_registers_source_check check (source in ('lei', 'mca', 'annual-report'));
