#!/usr/bin/env bash
# Verify a deployment manifest embeds the exact repo cards.css/tabs.js.
# Usage: tests/check-sync.sh [path-to-glance.yaml]
# Default: ../infra/cluster/apps/glance/glance.yaml (if you keep your
# manifests in a sibling checkout; pass an explicit path otherwise).
set -euo pipefail
cd "$(dirname "$0")/.."
TARGET="${1:-../infra/cluster/apps/glance/glance.yaml}"
python3 - "$TARGET" <<'PY'
import sys, yaml
path = sys.argv[1]
docs = list(yaml.safe_load_all(open(path)))
cm = next(d for d in docs if d.get("kind") == "ConfigMap" and d["metadata"]["name"] == "glance-assets")
for fname in ["cards.css", "tabs.js"]:
    embedded = cm["data"][fname].rstrip("\n")
    repo = open(fname).read().rstrip("\n")
    if embedded != repo:
        print("FAIL: %s in %s differs from repo %s" % (fname, path, fname), file=sys.stderr)
        sys.exit(1)
    print("OK: embedded %s matches repo (%d bytes)" % (fname, len(repo)))
import re
version = re.search(r"var VERSION = '([^']+)'", open("tabs.js").read()).group(1)
g = yaml.safe_load(next(d for d in docs if d["metadata"]["name"] == "glance-config")["data"]["glance.yml"])
head = g.get("document", {}).get("head", "")
assert "tabs.js?v=" + version in head, "document.head must pin tabs.js?v=" + version
assert "mc-home" in head, "document.head must set mc-home pre-paint"
print("OK: document.head pins tabs.js?v=%s and sets mc-home" % version)
PY
