# A2G — project context for Claude Code

A2G is an open-source DAW (Windows/macOS) created by Kageshima.
The name means "A to G": the seven note names are all the notes there are.
Concept notes (owner's master copy, Japanese) live outside this repo at
`~/workspace/proactivity/oss-daw-concept-notes.md` on Muse's machine.

## Decided (do not relitigate without the owner)

- Name: **A2G**. Project file extension: `.a2g` (JSON, versioned schema).
- Shell: Tauri 2 (Rust). UI: Svelte + Tailwind CSS + TypeScript.
- Engine: C++20 + JUCE + Tracktion Engine, separate process, IPC to shell.
- Plugin host: separate process, VST3 + CLAP first; AU later.
- License: GPL-3.0 (Tracktion Engine is GPL/commercial dual).
- Project format is JSON — not YAML (machine/AI editing reliability,
  strict typing, JSON Schema versioning).
- Design: standards built in, niches as extensions; first-party features
  are built on the public extension API (dogfooding, VS Code model).
- **Built-in features come first.** A2G is to match existing DAWs with its
  standard features alone, and to pass them by improving and adding in cycles.
- Decide soberly what is left to extensions. A feature that belongs in the
  core is never pushed out to an extension because that is easier.
- **Agent chat is not a core feature.** It is an extension that ships with
  A2G, built on the public API / MCP. The API comes first, then the chat.
- Docs and README in English. Specs in `openspec/` (OpenSpec flow:
  spec first, then implementation; tests verify against spec).
- CI: local scripts (`scripts/ci.sh`) first; keep GitHub Actions minimal.

## Owner's gates

- **UI work is design-reviewed by the owner and is NOT committed until he
  approves it.** Build UI in the working tree, show it, iterate; commit
  only after his explicit OK.
- No deploys, no public releases, no registrations without his explicit
  confirmation.
- One Claude Code session per project at a time.
- examples/kyunkyun-demo.a2g はユーザーが保存を依頼したお気に入りのデモ曲（2026-12-23）。テストフィクスチャではないので、今後のラウンドで上書き・再生成しないこと。内蔵デモが変わってもこのファイルはそのまま残す。

## Layout

See README.md "Repository layout". `packages/project-format` is the single
source of truth for the `.a2g` format; every component references it.
