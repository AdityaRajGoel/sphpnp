-- Listing-day figures read from the issue pages (sync-ipo-details), for issues the NSE bars
-- never see: BSE-only listings, most SME issues among them. fetch-ipos uses them only when
-- the catalogue and the NSE bars have nothing. Shape: _shared/ipo-listing-day.ts ListingFigures.
alter table public.ipos add column if not exists listing_figures jsonb;
