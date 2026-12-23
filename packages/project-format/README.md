# @a2g/project-format

The `.a2g` project format — the heart of A2G.

- `schema/project.schema.json` is the **single source of truth**. The UI,
  the engine, the CLI, and the MCP server all validate against it.
- A project file is plain JSON with deterministic formatting (stable key
  order, one element per block) so version-control diffs stay readable.
- Schema versions follow semver. Breaking changes bump the major version
  and ship with a migration in `tools/cli`.

## Versions

| Version | Change |
| --- | --- |
| 0.2.0 | Adds the optional `markers` and `loop`. Every 0.1.0 file is still valid. |
| 0.1.0 | First version. |

New optional fields bump the minor version. A reader accepts files up to its
own version and refuses newer ones, because it would drop what it does not know.
The current version is the last part of the schema's `$id`.

## Formatting

The same project always gives the same bytes:

- UTF-8, two-space indent, one property per line, LF, and a final newline
  (`JSON.stringify(value, null, 2)` plus `"\n"`).
- Object keys in alphabetical order.
- Numbers rounded to nine decimals, so that arithmetic noise makes no diffs.
- Tracks in their order on screen. Clips by `start`, then `id`. Notes by `start`,
  `pitch`, `duration`, then `velocity`. Markers by `position`, then `number`.

## What is not in the file

- **View state**, such as track heights, zoom and scroll: looking at a project
  must not change it.
- **Anything derived**, such as waveform peaks. An audio clip stores only the
  path of its `source`.

Positions and durations are in **beats** (quarter notes), not seconds, so
tempo changes never rewrite note data.
