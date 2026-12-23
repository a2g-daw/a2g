# A2G

**Every note there is — from A to G.**

A2G is an open-source digital audio workstation (DAW) for Windows and macOS.
Music has exactly seven note names: A, B, C, D, E, F, G. A2G is named after
covering all of them — and after a simple idea: take what each great DAW does
best, keep it as the standard, and make everything else extensible.

> **Status: pre-alpha.** A2G is in early development. Nothing here is ready
> for production use yet.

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
4. **AI is a first-class user.** A2G ships with an MCP server and a CLI, so
   an AI agent operates the same project through the same commands as the
   GUI — no screen scraping, no macros.
5. **Dogfooding.** First-party features are built on the same public
   extension API that third parties get, the way VS Code is built.

## Architecture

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
source of truth referenced by the UI, the engine, the CLI, and the MCP
server. Formatting is deterministic (stable key order, one element per
block) so version-control diffs stay readable.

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
| `docs` | Documentation |

## Roadmap

- **Phase 0** — Technical validation: host a VST3 plugin on Tracktion
  Engine and render audio headlessly through the CLI.
- **Phase 1** — The `.a2g` format, a minimal GUI, and headless export.
- **Phase 2** — Public extension API and MCP specification.
- **Phase 3** — Plugin sandboxing and recording.

## License

A2G is licensed under the **GNU General Public License v3.0**
(see [LICENSE](LICENSE)). This is a consequence of building on
Tracktion Engine, which is GPL/commercial dual-licensed — and a deliberate
choice: a standard tool for music should itself be open.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Specifications live in
[`openspec/`](openspec); please read the relevant spec before proposing
changes to existing behaviour.
