# Tauri shell

The Rust shell of the desktop app: the window, and opening and saving files
(`src/files.rs`). The menus are native too, but the UI makes them, from its own list of
commands (`../src/lib/menu.ts`). Process supervision (engine, plugin host) is wired here
later.

The web view can only write to files that the user picked in a dialog, and a file is
replaced whole or not at all.

Needs Rust. Run these in `apps/desktop`:

```sh
pnpm tauri dev            # window on the Vite dev server (port 8322)
pnpm tauri build --debug  # src-tauri/target/debug/bundle/macos/A2G.app, and a disk image
cargo test --manifest-path src-tauri/Cargo.toml
```

`pnpm tauri dev` starts the dev server itself, so port 8322 must be free.

The version is the one in `../package.json`. Bundles are not signed with a developer
certificate: on a Mac only "ad hoc", so macOS warns about a downloaded copy.
