#!/usr/bin/env bash
# BSE filings of unlisted companies whose bonds BSE lists: fetched from this host with Node,
# written by sync-unlisted-registers ("bse-filings") - see scripts/host-unlisted-filings.mts.
# DAYS=400 for the first fill.
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export MARKET_SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
export DAYS="${DAYS:-10}"
mkdir -p /var/log/sphpnp-sync
node --experimental-strip-types --no-warnings scripts/host-unlisted-filings.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') host-unlisted-filings /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
