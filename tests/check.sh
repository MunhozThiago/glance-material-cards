#!/usr/bin/env bash
# Gate for the shipped stylesheet: self-contained, small, original.
# Comments are stripped first, matching is case-insensitive.
# Fails (exit 1) on remote loads, data URIs, or oversize files.
set -euo pipefail
cd "$(dirname "$0")/.."
CSS=cards.css

fail() { echo "FAIL: $*" >&2; exit 1; }

stripped=$(python3 -c '
import re, sys
src = open("cards.css").read()
print(re.sub(r"/\*.*?\*/", "", src, flags=re.S))
')

if echo "$stripped" | grep -niE '@import|url[[:space:]]*\(|https?://|expression[[:space:]]*\(|javascript:|data:'; then
  fail "forbidden construct above (remote load, data URI, or script-like CSS)"
fi

size=$(wc -c < "$CSS")
[ "$size" -le 51200 ] || fail "cards.css is ${size}B (>50KB hard gate)"
if [ "$size" -gt 20480 ]; then
  echo "NOTE: ${size}B exceeds the ≤20KB minified target (hard gate is 50KB)"
fi

head -c 200 "$CSS" | grep -qi 'glance-material-cards' || fail "missing file header"

# tabs.js (optional search/recents module) hardening gate.
JS=tabs.js
if grep -nE 'eval[[:space:]]*\(|innerHTML|document\.write|https?://|new Function' "$JS"; then
  fail "tabs.js contains a forbidden construct (see above)"
fi
if command -v node >/dev/null 2>&1; then
  node --check "$JS" || fail "tabs.js failed node --check"
fi

# Version pins must agree everywhere a reader copies them from.
VERSION=$(grep -o "var VERSION = '[^']*'" "$JS" | cut -d"'" -f2)
[ -n "$VERSION" ] || fail "could not read VERSION from tabs.js"
for f in README.md tabs.js examples/template/glance.yml; do
  grep -q "tabs.js?v=$VERSION" "$f" || fail "$f does not pin tabs.js?v=$VERSION"
  stale=$(grep -o 'tabs.js?v=[0-9.]*' "$f" | grep -v "tabs.js?v=$VERSION" || true)
  [ -z "$stale" ] || fail "$f contains stale pin: $stale"
done

echo "OK: cards.css ${size}B, no remote loads, no data URIs; tabs.js gate passed (v$VERSION pins aligned)"
