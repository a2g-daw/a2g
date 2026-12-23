# @a2g/project-format

The `.a2g` project format — the heart of A2G.

- `schema/project.schema.json` is the **single source of truth**. The UI,
  the engine, the CLI, and the MCP server all validate against it.
- A project file is plain JSON with deterministic formatting (stable key
  order, one element per block) so version-control diffs stay readable.
- Schema versions follow semver. Breaking changes bump the major version
  and ship with a migration in `tools/cli`.

Positions and durations are in **beats** (quarter notes), not seconds, so
tempo changes never rewrite note data.
