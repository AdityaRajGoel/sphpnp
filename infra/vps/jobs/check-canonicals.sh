#!/usr/bin/env bash
# Every page's canonical must be its own URL. A build once shipped 247 pages whose
# canonical pointed at the homepage, which tells Google to drop them as duplicates.
#   check-canonicals.sh <dist>      exit 1 and up to five examples when any page is wrong
# One exception: a renamed stock's old address (scripts/lib/renamed-stocks.mjs) forwards at
# once and names the new page. It passes only when both agree and the new page is in the build.
set -euo pipefail

DIST=${1:?usage: check-canonicals.sh <dist>}
SITE=https://www.sphpnp.com

# Symbols such as M&M are URL-encoded in the canonical (M%26M); compare decoded.
# Only those need Python: starting it for each of 4,000 pages made this check take minutes.
decode() {
  case "$1" in *%*|*'&'*) ;; *) printf '%s\n' "$1"; return ;; esac
  python3 -c 'import sys, urllib.parse; print(urllib.parse.unquote(sys.argv[1]).replace("&amp;", "&"))' "$1"
}

wrong=0
while IFS= read -r -d '' f; do
  rel=${f#"$DIST"}; rel=${rel%.html}
  case "$rel" in /404|/ipo-shell|/google*|/yandex*) continue ;; /index) rel=/ ;; esac
  head=$(sed -n '1,/<\/head>/p' "$f")
  got=$(grep -oE '<link[^>]*rel="canonical"[^>]*>' <<< "$head" | head -1 | grep -oE 'href="[^"]*"' | cut -d'"' -f2 || true)
  got=$(decode "$got")
  [ "$got" = "$SITE$rel" ] && continue
  if [[ "$rel" == /stock/* ]]; then
    to=$(grep -oE '<meta http-equiv="refresh" content="0; url=/stock/[^"]+"' <<< "$head" | head -1 | sed -E 's/.*url=([^"]+)"/\1/' || true)
    to=$(decode "$to")
    if [ -n "$to" ] && [ "$got" = "$SITE$to" ] && [ -s "$DIST$to.html" ]; then continue; fi
  fi
  wrong=$((wrong + 1))
  if [ "$wrong" -le 5 ]; then echo "canonical mismatch: $rel -> ${got:-<none>}" >&2; fi
done < <(find "$DIST" -name '*.html' -print0)

[ "$wrong" -eq 0 ] || { echo "$wrong pages have a missing or foreign canonical - not deploying" >&2; exit 1; }
