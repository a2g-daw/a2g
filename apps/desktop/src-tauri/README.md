# Tauri shell

The Rust shell of the desktop app. For now it only opens a window with the
UI in it. The file system and process supervision (engine, plugin host) are
wired here later.

Needs Rust. Run these in `apps/desktop`:

```sh
pnpm tauri dev            # window on the Vite dev server (port 8322)
pnpm tauri build --debug  # src-tauri/target/debug/bundle/macos/A2G.app
```

`pnpm tauri dev` starts the dev server itself, so port 8322 must be free.
