# @a2g/desktop

The A2G desktop app: a Svelte + Tailwind + TypeScript UI in a Tauri 2
shell ([`src-tauri/`](src-tauri/README.md)).

## UI development preview

The UI runs on Vite with hot module replacement — no Tauri or engine
needed:

```sh
pnpm install   # from the repository root
pnpm --filter @a2g/desktop dev
```

Then open http://localhost:8322 (the dev server also binds the LAN /
tailnet interface, so it can be checked from a phone browser). The port
is deliberately not Vite's default 5173, which other projects use.
MIDI and instrument tracks play through a simple WebAudio preview sound;
audio tracks are silent. The real engine connects over IPC later.
Saving is a download here. What only the app does goes through `src/lib/desktop.ts`.

The checks in [`tests/ui`](../../tests/ui) drive this preview in a browser.
