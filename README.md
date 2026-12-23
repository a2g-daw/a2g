# A2G

**Every note there is — from A to G.**

A2G is an open-source digital audio workstation (DAW) for Windows and macOS.
Music has exactly seven note names: A, B, C, D, E, F, G. A2G is named after
covering all of them — and after a simple idea: take what each great DAW does
best, keep it as the standard, and make everything else extensible.

![The A2G window: arrangement, inspector and piano roll](docs/images/a2g.png)

> **Status: pre-alpha.** The editing interface and the project format work
> today, in a browser preview. **The audio engine is not connected yet**: you
> hear simple preview sounds, and there is no recording, plugin hosting or
> audio export. Do not use A2G for real work yet.

## Why another DAW?

Modern DAWs are powerful, but they share a few structural problems:

- **Project files are opaque binaries.** You cannot diff them, review them,
  or let a tool safely edit them.
- **A crashing plugin can kill the whole DAW** and your unsaved work with it.
- **Extensibility is whatever the vendor allows.** If a workflow is not
  anticipated, it is not possible.
- **Licensing friction**: dongles, subscriptions, activation servers.

A2G is designed around the opposite choices.

## Design principles

1. **Text is the project.** An `.a2g` project is plain JSON with a versioned
   schema. It diffs cleanly in Git, and both humans and AI agents can read,
   write, and verify it.
2. **Standards built in, niches as extensions.** The proven strengths of
   existing DAWs (deep MIDI editing, fast piano roll, session workflows)
   are standard features. Specialized or personal preferences live in
   extensions that can replace or add UI parts and behaviour.
3. **Crash isolation.** Plugins run in a separate host process. A plugin
   crash never takes the DAW down.
4. **AI is a first-class user.** An MCP server and a CLI are to let an AI
   agent operate the same project through the same commands as the GUI — no
   screen scraping, no macros. The text format already lets one read and
   edit a project today.
5. **Dogfooding.** First-party features are to be built on the same public
   extension API that third parties get, the way VS Code is built.
6. **Usability first.** Commands say why they cannot run, errors say what is
   wrong, everything musical can be undone, and a project opens the way you
   left it.

## What works today

| Area | State |
| --- | --- |
| **Arrangement**: tracks, moving and editing several clips at once, snap, loop, markers, zoom | Works |
| **Piano roll**: notes, velocity, quantize, cut, copy and paste | Works |
| **Mixer**: volume, pan, mute, solo, Stereo Out | Works on the preview sound; the meters are estimates |
| **Undo and redo**, keyboard shortcuts | Works |
| **`.a2g` files**: save, open, upgrade from older versions | Works, through browser downloads |
| **Sound** | Preview voices for MIDI and instrument tracks; audio tracks are silent |
| **Audio engine**, recording, audio import and export | Not yet |
| **Plugins** (VST3, CLAP) | Not yet |
| **Desktop app** (Tauri shell, installers) | Not yet; runs in a browser |
| **MCP server, CLI, extension API** | Designed, not yet built |

The preview is limited to 16 bars in 4/4. It has been checked in Google Chrome
on a Mac only.

## Try it

You need [Node.js](https://nodejs.org) 22.18 or later and [pnpm](https://pnpm.io).
In a copy of this repository:

```sh
pnpm install
pnpm --filter @a2g/desktop dev
```

Then open <http://localhost:8322>. A demo project is loaded. The server can also
be reached from your local network; add `--host 127.0.0.1` to prevent that.

| Command | What it does |
| --- | --- |
| `pnpm --filter @a2g/desktop build` | Production build, in `apps/desktop/dist` |
| `bash scripts/ci.sh` | All checks and the build; needs Google Chrome |
| `bash scripts/docs.sh` | The [manual](docs/manual.adoc) as HTML and PDF, in `docs/build`; needs Asciidoctor |

## Architecture

This is the design. Of these parts, only the UI exists so far.

```
┌─────────────┐   IPC    ┌──────────────┐   IPC    ┌──────────────┐
│  UI (Svelte)│ ◄──────► │ Shell (Rust) │ ◄──────► │ Audio engine │
└─────────────┘          │   (Tauri)    │          │ (C++/JUCE +  │
                         └──────────────┘          │  Tracktion)  │
                                                   └──────┬───────┘
                                                          │ IPC
                                                   ┌──────▼───────┐
                                                   │ Plugin host  │
                                                   │ (VST3 / CLAP)│
                                                   └──────────────┘
```

- **Shell** — Tauri 2 / Rust. Windows, files, process supervision.
- **UI** — Svelte + Tailwind CSS + TypeScript. Heavy surfaces (waveforms,
  meters, piano roll) render on Canvas/WebGL.
- **Engine** — C++20, JUCE + Tracktion Engine, running as its own process.
  No garbage-collected language touches the real-time audio path.
- **Plugin host** — a separate process hosting VST3 and CLAP plugins
  (both SDKs are MIT-licensed). Audio Units support is planned for a
  later phase on macOS.

## The .a2g project format

A project is a single JSON document (extension: `.a2g`) validated against a
versioned JSON Schema. The schema lives in
[`packages/project-format`](packages/project-format) and is the single
source of truth for every part of A2G. Formatting is deterministic (stable
key order, one property per line) so version-control diffs stay readable.

The compatibility promise, in brief:

- **Old files always open.** They are upgraded step by step, and nothing in
  them is silently dropped.
- **Newer files are refused with the reason**, never partly loaded.
- **Nothing is removed quietly**: a field is deprecated first, then migrated,
  and removed only at a major version.

It starts with the first public release. The development versions are already
held to it, by checks that open a project of every version so far. The
[format README](packages/project-format/README.md) has the full rules.

## Repository layout

| Path | What |
| --- | --- |
| `apps/desktop` | The Tauri desktop app (Svelte UI + Rust shell) |
| `engine` | C++ audio engine (JUCE + Tracktion Engine) |
| `host` | Plugin host process (VST3 / CLAP) |
| `packages/project-format` | `.a2g` JSON Schema and shared types |
| `packages/protocol` | UI ⇄ engine IPC contract |
| `packages/ui` | Layout foundation and standard components |
| `packages/extension-api` | Public extension API (TypeScript) |
| `tools/cli` | Headless rendering and project manipulation |
| `tools/mcp-server` | MCP server for AI agents |
| `extensions` | First-party extensions built on the public API |
| `openspec` | Specifications |
| `docs` | The manual, in AsciiDoc |
| `scripts` | Local CI and the manual's build |
| `tests/ui` | Checks that use the app in a headless browser |

Only `apps/desktop` (without the Rust shell), `packages/project-format`,
`docs`, `scripts` and `tests` have working content. The others hold a
description of what will go there.

## Roadmap

The project is between phases 0 and 1: the format and the GUI came first, and
the engine work of phase 0 is still ahead.

- **Phase 0** — Technical validation: host a VST3 plugin on Tracktion
  Engine and render audio headlessly through the CLI.
- **Phase 1** — The `.a2g` format, a minimal GUI, and headless export.
- **Phase 2** — Public extension API and MCP specification.
- **Phase 3** — Plugin sandboxing and recording.

## Support the project

A2G is free and open source. Donations will help to pay for its development.

<!-- PLACEHOLDER: replace DONATION_LINK_PLACEHOLDER with the Stripe donation link,
     here and in .github/FUNDING.yml, and remove "not open yet". -->
**[Donate](DONATION_LINK_PLACEHOLDER)** (not open yet: the link is a placeholder)

## License

A2G is licensed under the **GNU General Public License v3.0**
(see [LICENSE](LICENSE)). This is a consequence of building on
Tracktion Engine, which is GPL/commercial dual-licensed — and a deliberate
choice: a standard tool for music should itself be open.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Specifications live in
[`openspec/`](openspec); please read the relevant spec before proposing
changes to existing behaviour. `bash scripts/ci.sh` must pass.
