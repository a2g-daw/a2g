#!/usr/bin/env bash
# Builds the manual, docs/manual.adoc, as HTML and PDF in docs/build/.
#
# Needs Node and Asciidoctor with Asciidoctor PDF:
#   macOS:      brew install asciidoctor
#   elsewhere:  gem install asciidoctor asciidoctor-pdf
set -euo pipefail
cd "$(dirname "$0")/../docs"
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
export LANG=en_US.UTF-8

for tool in node asciidoctor asciidoctor-pdf; do
  if ! command -v "$tool" >/dev/null; then
    echo "docs: $tool was not found (see the top of scripts/docs.sh)" >&2
    exit 1
  fi
done

rm -rf build
mkdir build
version="$(node -p 'require("../packages/project-format/schema/project.schema.json").$id.split("/").at(-1)')"

# The shortcut tables. tests/ui/parts/shortcuts.mjs holds shortcuts.json against the app.
node - >build/shortcuts.adoc <<'JS'
const keys = (press, mod) =>
  press.filter((p) => mod === "Ctrl" || !p.startsWith("Ctrl")).map((p) => `kbd:[${p.replace("Mod", mod)}]`);
for (const { title, note, keys: rows } of require("./shortcuts.json")) {
  console.log(`== ${title}\n`);
  if (note) console.log(`${note}\n`);
  console.log(`[cols="2,2,4",options="header"]\n|===\n| Mac | Windows | Action\n`);
  for (const { press, does } of rows) {
    console.log(`| ${["Cmd", "Ctrl"].map((mod) => keys(press, mod).join(" or ")).join("\n| ")}\n| ${does}\n`);
  }
  console.log("|===\n");
}
JS

# A missing image or a bad reference fails the build.
options=(--failure-level=WARN --attribute "format-version=$version" manual.adoc)
# One file that loads nothing from the network, so no web fonts.
asciidoctor --out-file build/a2g-manual.html --attribute webfonts! "${options[@]}"
asciidoctor-pdf --out-file build/a2g-manual.pdf --attribute icons=font --theme pdf-theme.yml "${options[@]}"

for file in build/a2g-manual.html build/a2g-manual.pdf; do
  test -s "$file"
  echo "docs/$file"
done
