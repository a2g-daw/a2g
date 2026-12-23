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

## Layout

See "Repository layout" in the README before placing new code.
