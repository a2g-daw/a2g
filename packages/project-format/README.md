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
| 0.6.0 | Adds the optional `playhead` and `mixer` to `view`. Older files are still valid. |
| 0.5.0 | Adds the optional `view`. Older files are still valid. |
| 0.4.0 | Adds the optional `metronome`. Older files are still valid. |
| 0.3.0 | Adds the optional `height`, `muted`, `solo` and `armed` on tracks, and `master`. Older files are still valid. |
| 0.2.0 | Adds the optional `markers` and `loop`. Every 0.1.0 file is still valid. |
| 0.1.0 | First version. |

New optional fields bump the minor version. A reader accepts files up to its
own version and refuses newer ones, because it would drop what it does not know.
The current version is the last part of the schema's `$id`.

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
