# Contributing to A2G

A2G is in pre-alpha. The architecture and the `.a2g` format are still
being established, so the most valuable contributions right now are
specification discussions and small, well-scoped changes.

## Ground rules

- **Spec first.** Behaviour changes start as a spec under `openspec/`.
  Implementation follows the spec; tests verify against it.
- **The format is sacred.** Anything touching `.a2g` goes through
  `packages/project-format` — the schema there is the single source of
  truth for the UI, engine, CLI, and MCP server.
- **English** for code, comments, docs, and commit messages.
- Keep changes small and precisely scoped.

## Checks

Run `bash scripts/ci.sh` before proposing a change. It needs Node 22.18 or later,
`pnpm install` and Google Chrome, takes a minute or two, and stops at the first
failure. In order, it runs:

1. the checks of the project format: every fixture opens with nothing lost;
2. the UI checks, which use the app in a headless browser
   (see [`tests/ui`](tests/ui/README.md));
3. a type check and the production build, which must have no warnings;
4. the manual, if Asciidoctor is installed.

Commands, menus and keyboard shortcuts are listed in one place,
`apps/desktop/src/lib/command-list.ts`. The menus, the tooltips and the manual are made
from it, and the checks compare it with the keys that the app acts on, in both directions.

UI changes are design-reviewed by the project owner before they are merged.

## Layout

See "Repository layout" in the README before placing new code.
