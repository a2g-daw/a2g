# Changelog

What changed for the people who use A2G. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). The `.a2g` format has versions of its own,
listed in [`packages/project-format`](packages/project-format/README.md#versions).

## [Unreleased]

Nothing has been released yet. This is everything so far.

### Added

- **Desktop app** (Tauri 2), built and tried on a Mac so far. It saves to real files, with
  Save As, asks about unsaved edits before it closes, and has native menus.
  File > Export shows what is planned; nothing can be exported yet.
- **Arrangement**: tracks that can be added, renamed, duplicated, reordered and resized;
  clips that can be created, moved across tracks, trimmed, split, duplicated, cut, copied
  and pasted, one or several at a time; box selection, snap, loop, named markers and zoom.
- **Piano roll**: drawing, moving and resizing notes, velocity, quantize, and a grid of
  its own.
- **Mixer**: volume, pan, mute, solo and Stereo Out.
- **Preview sound**: simple voices for MIDI and instrument tracks, and a metronome. Audio
  tracks are silent, because the audio engine is not connected yet.
- Undo and redo of everything that belongs to the music, a toolbar whose commands say why
  they cannot run, and keyboard shortcuts for all of it.
- **The `.a2g` project format**, from 0.1.0 to 0.7.0: plain JSON with a schema and
  deterministic formatting. It holds the music, the mixer, the loop, markers and the view.
  Files of every earlier version still open.
- **A manual** as HTML and PDF. Its tables of shortcuts and menus are generated from the
  app's own list of commands.
