#!/usr/bin/env bash
# SEBI orders and corporate-action filings for every tracked stock: the searches are
# fetched from this host with Node and written by sync-sebi-actions (modes "plan" and
# "ingest"). SEBI has refused the function's own Deno fetch (HTTP 530) since mid-December
# 2026 while Node on this host is answered - see scripts/host-sebi-actions.mts.
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export MARKET_SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
mkdir -p /var/log/sphpnp-sync
node --experimental-strip-types --no-warnings scripts/host-sebi-actions.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') host-sebi-actions /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
