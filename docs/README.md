# A2G documentation

- `manual.adoc` is the user manual. Its chapters are in `manual/`.
- `shortcuts.json` lists the keyboard shortcuts. The manual's tables are made from
  it, and the UI checks compare it with the app.
- `examples/` holds the project shown in the manual. The format checks validate it.
- `images/` holds the screenshots, made with `tests/ui/shots.mjs`.

`bash scripts/docs.sh` builds the manual as HTML and PDF in `docs/build/`, which is
not committed. It needs Asciidoctor (`brew install asciidoctor` on a Mac).

Specifications live in [`openspec/`](../openspec), and the project format is described
in [`packages/project-format`](../packages/project-format).
