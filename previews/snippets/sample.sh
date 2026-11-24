#!/usr/bin/env bash
set -euo pipefail
THEME="${1:-saggar-light}"
for f in themes/*.json; do
  if [[ -s "$f" ]]; then
    echo "ok: $f ($(wc -c < "$f") bytes)"  # size check
  fi
done
exit 0
