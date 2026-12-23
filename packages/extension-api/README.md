# @a2g/extension-api

The public API for A2G extensions. Extensions can add or replace UI parts
(panels, editors, views), register commands, and operate on the project
through the same operations the built-in UI uses.

First-party features are built on this API too (see `extensions/`) — if a
built-in feature needs a capability, the capability becomes public.
