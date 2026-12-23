# @a2g/desktop

The A2G desktop app: a Svelte + Tailwind + TypeScript UI in a Tauri 2
shell (`src-tauri/`, wired in a later step).

## UI development preview

The UI runs on Vite with hot module replacement — no Tauri or engine
needed:

```sh
pnpm install   # from the repository root
pnpm --filter @a2g/desktop dev
```

Then open http://localhost:5173 (the dev server also binds the LAN /
tailnet interface, so it can be checked from a phone browser).
Playback in this preview is visual only; the real engine connects over
IPC later.
