-- What a company's newest yearly report to the US regulator says beyond its accounts, read by sync-sec
-- together with the sales split. ReportFacts in _shared/sec-facts.ts:
-- { "end", "currency", "contracted", "research", "buybacks", "tax": { "value", "before" } | null each,
--   "customers": [{ "name", "share", "before" }], "debt": [due within a year, year 2, 3, 4, 5, after that] | null }
alter table sec_companies add column if not exists facts jsonb;
-- Reports already read for their sales are due once more. The sales shown stay until then.
update sec_companies set sales_from = null where facts is null and sales_from is not null;
