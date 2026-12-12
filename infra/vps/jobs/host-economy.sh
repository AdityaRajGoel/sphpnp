#!/usr/bin/env bash
# Fetches the economy feeds (RBI, SEBI, NSE circulars, FBIL reference rates) from this host
# and posts them to sync-economy. Backfill the reference rates once: REF_DAYS=400 host-economy.sh
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
export SYNC_URL="http://127.0.0.1:8000/functions/v1/sync-economy"
mkdir -p /var/log/sphpnp-sync
node --experimental-strip-types scripts/host-economy.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') host-economy /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
