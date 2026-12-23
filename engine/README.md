# A2G engine

The audio engine: C++20 on JUCE + Tracktion Engine, running as its own
process and talking to the shell over the contract in
`packages/protocol`.

No garbage-collected language runs on the real-time audio path.

Build wiring (CMake) lands with Phase 0: hosting a VST3 plugin and
rendering through the CLI.
