# @a2g/protocol

The typed IPC contract between the shell/UI, the audio engine, and the
plugin host. Commands (play, stop, edit) and events (position, meters,
state changes) are defined here once and generated for TypeScript, Rust,
and C++ so the three processes can never drift apart.
