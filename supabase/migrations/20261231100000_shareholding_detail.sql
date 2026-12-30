-- Who owns the company, from the shareholding XBRL sync-nse-disclosures already reads for the
-- pledge: ShareholdingDetail in _shared/nse-disclosures.ts. {} once read with nothing to keep.
-- No PANs, and no individuals' names. The table's own policy and grants cover the column.
alter table nse_shareholding_filings add column if not exists detail jsonb;
