#!/usr/bin/env bash
# A2G local CI. GitHub Actions stays minimal by design; this script is
# the source of truth for "does it build and pass".
#
# Needs Node 22.18 or later, Google Chrome and `pnpm install`. The desktop shell is
# checked too if Rust is installed, and the manual is built if Asciidoctor is.
set -euo pipefail
cd "$(dirname "$0")/.."

# Homebrew's folders are not on the PATH of every shell that runs this.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.cargo/bin"
if ! command -v node >/dev/null; then
  echo "ci: Node was not found" >&2
  exit 1
fi
if ! node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)'; then
  echo "ci: Node 22.18 or later is needed; this is $(node -v)" >&2
  exit 1
fi

step() { printf '\nci: %s\n' "$1"; }

step "version"
# The version is the one in apps/desktop/package.json. Tauri reads it from there.
node -e '
const app = require("./apps/desktop/package.json").version;
const shell = require("./apps/desktop/src-tauri/tauri.conf.json").version;
if (shell !== "../package.json") throw `tauri.conf.json must take its version from ../package.json, but has ${shell}`;
console.log(app);'

step "project format: fixtures and migrations"
node --test packages/project-format/test/format.test.mjs

step "UI checks"
node tests/ui/run.mjs

step "production build"
cd apps/desktop
node node_modules/typescript/bin/tsc --noEmit
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
node node_modules/vite/bin/vite.js build 2>&1 | tee "$log"
if grep -qiE 'warn|deprecat' "$log"; then
  echo "ci: the build has warnings" >&2
  exit 1
fi
cd ../..

step "desktop shell" # after the build, which it embeds
if command -v cargo >/dev/null; then
  cargo test --quiet --locked --manifest-path apps/desktop/src-tauri/Cargo.toml
else
  echo "ci: SKIPPED, because Rust is not installed"
fi

step "manual"
node scripts/manual.mjs
if command -v asciidoctor >/dev/null && command -v asciidoctor-pdf >/dev/null; then
  bash scripts/docs.sh
else
  echo "ci: SKIPPED, because Asciidoctor is not installed (see scripts/docs.sh)"
fi

printf '\nci: all passed\n'
