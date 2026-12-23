#!/usr/bin/env bash
# Builds what a release offers for the system it runs on, into dist/release/:
#   macOS    the disk image, the manual, and notes.md with the changes of this version
#   Windows  the installer
# and SHA256SUMS-<system>.txt over the files to download. It publishes nothing.
#
# usage: scripts/release-build.sh [rust target, such as universal-apple-darwin]
# Needs what scripts/ci.sh needs, and Rust. On macOS also Asciidoctor.
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$PATH:$HOME/.cargo/bin:/opt/homebrew/bin:/usr/local/bin"
target="${1:-}"

version="$(node -p 'require("./apps/desktop/package.json").version')"
if [ "${GITHUB_REF_TYPE:-}" = tag ] && [ "$GITHUB_REF_NAME" != "v$version" ]; then
  echo "release: the tag is $GITHUB_REF_NAME, but apps/desktop/package.json says $version" >&2
  exit 1
fi

case "$(uname -s)" in
  Darwin) system=macos made='dmg/*.dmg' ;;
  MINGW* | MSYS*) system=windows made='nsis/*.exe' ;;
  *) echo "release: there is no build for $(uname -s)" >&2; exit 1 ;;
esac

out="$PWD/dist/release"
bundle="apps/desktop/src-tauri/target/${target:+$target/}release/bundle"
rm -rf "$out" "$bundle" # no installer of an earlier version may slip in
mkdir -p "$out"

if [ "$system" = macos ]; then
  bash scripts/docs.sh
  cp docs/build/a2g-manual.html docs/build/a2g-manual.pdf "$out"
  # The section of this version in the changelog, up to the next one.
  awk -v heading="## [$version]" '/^## \[/ { on = index($0, heading) == 1; next } on' CHANGELOG.md >"$out/notes.md"
  if [ "${GITHUB_REF_TYPE:-}" = tag ] && ! grep -q '[^[:space:]]' "$out/notes.md"; then
    echo "release: CHANGELOG.md has no section for $version" >&2
    exit 1
  fi
fi

# CI=true keeps the disk image from being arranged in a Finder window.
(cd apps/desktop && CI=true pnpm tauri build ${target:+--target "$target"})
# shellcheck disable=SC2086 # the pattern is meant to expand
cp "$bundle"/$made "$out"

cd "$out"
find . -type f ! -name notes.md ! -name 'SHA256SUMS*' | sed 's|^\./||' | sort | tr '\n' '\0' |
  xargs -0 shasum -a 256 >"SHA256SUMS-$system.txt"
cat "SHA256SUMS-$system.txt"
