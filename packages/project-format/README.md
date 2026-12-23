# @a2g/project-format

The `.a2g` project format — the heart of A2G.

- `schema/project.schema.json` is the **single source of truth**. The UI,
  the engine, the CLI, and the MCP server all validate against it.
- A project file is plain JSON with deterministic formatting (stable key
  order, one element per block) so version-control diffs stay readable.
- `src/migrations.ts` brings files of earlier versions up to the current one.
- `src/json-schema.ts` checks a project against the schema and says what is wrong.
- `fixtures/` holds one project per version, and `test/` proves that all of them still
  open with nothing lost. `scripts/ci.sh` runs it, or run it alone with
  `pnpm --filter @a2g/project-format test`.

## Versioning

The format follows **semantic versioning**:

| Change | Version | Examples |
| --- | --- | --- |
| **Additive change** | **minor** | A new optional field |
| **Fix** | **patch** | A clearer description; never a change in which files are valid |
| **Breaking change** | **major** | Removing or renaming a field, or changing what one means |

An app reads every version up to its own minor version. A file with a newer minor
version is refused too, because an older app would lose what it does not know.

Before 1.0.0 the same rule applies, and no breaking change has been made so far.

## Compatibility

A project must outlive the version of A2G that made it.

1. **Old files always open.** A `.a2g` file written by any released version opens
   in every later version. It is upgraded in explicit steps, one version at a time
   (0.1 → 0.2 → … → current), and nothing in it is silently dropped.
2. **New files in old apps fail loudly.** An app refuses a file from a newer version
   than it knows and says why. It never loads part of one, and the project that is
   open stays as it was.
3. **Nothing is removed quietly.** A field goes in three stages: it is deprecated,
   still read and documented as such; a migration carries its data somewhere safe;
   and only then, at a major version, is it removed from the schema.
4. **From when.** The promise starts with the first public release. The development
   versions, 0.1.0 to 0.7.0, are covered by the same steps and fixtures.

What follows from this:

- Opening a file does not change it on disk. Saving writes the current version, and
  after that older apps refuse it, by rule 2.
- A file is upgraded first and then checked against the current schema.
- **A default never just changes.** A file that leaves a field out relies on it, so a
  new default needs a new version whose step writes the old value into older files.
- **A rule never just gets stricter**, for the same reason: narrowing a range or an
  `enum`, or making a field required, needs a step that makes older files fit.
- Patch versions never change which files are valid.

### Changing the format

1. Edit the schema and the version in its `$id`.
2. Add a step at the end of `src/migrations.ts`, even if it has nothing to do. Never
   edit a released step.
3. Save a project with the new build and add it as `fixtures/<version>.a2g`. It should
   use what the version added. Never edit or replace an existing fixture.
4. Freeze it: in `fixtures/`, run `shasum -a 256 <version>.a2g >> SHA256SUMS`. The
   checks fail if a fixture no longer matches.
5. Add a row to the table below, update `docs/examples/one-note.a2g`, and run the checks.

### Fixtures

All seven are the same short song, each adding what its version could express. 0.1.0 is
written by hand, since no app ever saved that version. The others were saved by the app
as it was at that version, each starting from the fixture before it.

## Versions

| Version | Change |
| --- | --- |
| 0.7.0 | Adds the optional `name` on markers. Older files are still valid. |
| 0.6.0 | Adds the optional `playhead` and `mixer` to `view`. Older files are still valid. |
| 0.5.0 | Adds the optional `view`. Older files are still valid. |
| 0.4.0 | Adds the optional `metronome`. Older files are still valid. |
| 0.3.0 | Adds the optional `height`, `muted`, `solo` and `armed` on tracks, and `master`. Older files are still valid. |
| 0.2.0 | Adds the optional `markers` and `loop`. Every 0.1.0 file is still valid. |
| 0.1.0 | First version. Track volume was first limited to 1, and raised to 2 without a new version. |

The current version is the last part of the schema's `$id`.

## Markers

| Field | Meaning | If absent |
| --- | --- | --- |
| `markers[].number` | Unique within the project. Shown if there is no name | required |
| `markers[].position` | Position in beats | required |
| `markers[].name` | Shown in place of the number | the marker shows its number |

An empty `name` is read as no name. It is never written: a marker without a name has no
`name` field. The number stays when a marker gets a name, and names need not be unique.

## Mixer, track and metronome state

A project is saved the way it was left, so these are part of the file. All are
optional to read and always written.

| Field | Meaning | If absent |
| --- | --- | --- |
| `tracks[].height` | Lane height in pixels, 40 to 240 | 72 |
| `tracks[].muted` | Mute | `false` |
| `tracks[].solo` | Solo | `false` |
| `tracks[].armed` | Record arm | `false` |
| `master.volume` | Stereo Out level, linear gain, 0 to 2 | 0.7 (about -3 dB) |
| `master.pan` | Stereo Out pan, -1 to 1 | 0 |
| `master.muted` | Stereo Out mute | `false` |
| `metronome.enabled` | Metronome on or off | `false` |

## View

`view` holds how the project looked when it was saved, so that it opens looking
the same. Every field is optional. Changing the view is **not an edit**: an app
must not report unsaved changes for it, and writes the current view whenever the
project is saved.

| Field | Meaning | If absent |
| --- | --- | --- |
| `playhead` | Playhead position in beats | 0 |
| `arrangement.zoom` | Time zoom; 1 fits the whole timeline to the window | 1 |
| `arrangement.scrollLeft` | First visible beat | 0 |
| `arrangement.scrollTop` | Vertical scroll in pixels | 0 |
| `arrangement.snap` | Snap on or off | `true` |
| `arrangement.grid` | Snap grid in beats: 1, 0.5, 0.25 or 0.125 | 1 |
| `pianoRoll.pixelsPerBeat` | Time zoom | 40 |
| `pianoRoll.rowHeight` | Pitch zoom, in pixels per semitone | 14 |
| `pianoRoll.scrollLeft` | First visible beat | the open clip is brought into view |
| `pianoRoll.topPitch` | MIDI pitch of the top visible row | the same |
| `pianoRoll.grid` | Grid in beats, as above | 0.25 |
| `mixer.scrollLeft` | First visible channel strip, counted from 0 | 0 |
| `lowerZone.tab` | `"mixer"` or `"pianoRoll"` | `"mixer"` |
| `lowerZone.height` | Height in pixels | 324 |
| `selected.track`, `selected.clip` | Ids of the selected track and clip, which the piano roll shows | the first track, no clip |

Sizes that do not suit the window are limited on screen, not refused, and so is a
playhead past the end. The loop, on or off, is not part of the view: see `loop`. The piano
roll's scroll is written only while the piano roll is showing. A `selected` id that
does not exist is ignored.

## Formatting

The same project always gives the same bytes:

- UTF-8, two-space indent, one property per line, LF, and a final newline
  (`JSON.stringify(value, null, 2)` plus `"\n"`).
- Object keys in alphabetical order.
- Numbers rounded to nine decimals, so that arithmetic noise makes no diffs.
- Tracks in their order on screen. Clips by `start`, then `id`. Notes by `start`,
  `pitch`, `duration`, then `velocity`. Markers by `position`, then `number`.

## What is not in the file

- **What only matters while working**: whether it is playing, selected notes, the
  clipboard and the undo history.
- **Anything derived**, such as waveform peaks. An audio clip stores only the
  path of its `source`.

Positions and durations are in **beats** (quarter notes), not seconds, so
tempo changes never rewrite note data.
