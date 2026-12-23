# A2G plugin host

Plugins (VST3 and CLAP; both SDKs are MIT-licensed) run here, in a
process separate from both the UI and the engine. If a plugin crashes,
the host restarts and the session survives.

Audio Units (macOS) are planned for a later phase.
