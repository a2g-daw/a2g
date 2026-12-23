# A2G documentation

- `manual.adoc` is the user manual. Its chapters are in `manual/`.
- What can be derived is generated: the tables of shortcuts and menus, and the version
  numbers. `scripts/manual.mjs` makes them on every build from the code, and says from
  what. Everything else is written by hand.
- `extensions/` is the guide for developers of extensions. The API is still being designed.
- `examples/` holds the project shown in the manual. The format checks validate it.
- `images/` holds the screenshots, made with `tests/ui/shots.mjs`.

`bash scripts/docs.sh` builds the manual as HTML and PDF in `docs/build/`, which is
not committed. `scripts/ci.sh` and the release build run it too. It needs Asciidoctor (`brew install asciidoctor` on a Mac).

Specifications live in [`openspec/`](../openspec), and the project format is described
in [`packages/project-format`](../packages/project-format).
