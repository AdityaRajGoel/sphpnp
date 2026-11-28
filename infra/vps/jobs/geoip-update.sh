#!/usr/bin/env bash
# Monthly: DB-IP Lite city and ASN databases for jobs/security-report.py
# (CC BY 4.0, https://db-ip.com). Lookups are offline: no visitor IP leaves the server.
# This month's file, else last month's; a failed download keeps the copy already here.
set -uo pipefail
DIR=/var/lib/sphpnp/geoip
LOG="/var/log/sphpnp-sync/$(date +%F).log"
mkdir -p "$DIR"
for kind in city asn; do
  status=FAILED
  for month in "$(date +%Y-%m)" "$(date -d '-1 month' +%Y-%m)"; do
    if curl -sfL -m 600 "https://download.db-ip.com/free/dbip-$kind-lite-$month.mmdb.gz" | gunzip > "$DIR/.$kind.mmdb" \
      && [ -s "$DIR/.$kind.mmdb" ]; then
      mv "$DIR/.$kind.mmdb" "$DIR/dbip-$kind-lite.mmdb"; status="ok $month"; break
    fi
  done
  rm -f "$DIR/.$kind.mmdb"
  echo "$(date '+%F %T') geoip-update $kind $status" >> "$LOG"
done
