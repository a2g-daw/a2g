#!/usr/bin/env bash
# A2G local CI. GitHub Actions stays minimal by design; this script is
# the source of truth for "does it build and pass".
set -euo pipefail
cd "$(dirname "$0")/.."

echo "ci: scaffold only — build/test steps land with Phase 0."
