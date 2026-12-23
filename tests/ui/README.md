# UI checks

These use the app in a headless Google Chrome, with real mouse and key events, and
check what happens. They have no dependencies besides Node 22.18 or later.

```sh
node tests/ui/run.mjs               # everything, in about a minute
node tests/ui/run.mjs notes file    # only some parts
```

`run.mjs` starts its own server on a free port and runs the files in `parts/` side by
side. `CHROME` sets the path to the browser if it is not found.

To use a server that is already running, on port 8322 or at `A2G_URL`:

```sh
node tests/ui/part.mjs notes                    # one part
node tests/ui/shots.mjs .work/shots/today       # screenshots
```

`browser.mjs` starts Chrome and has the helpers. Its temporary profile is deleted
however the run ends, and each run also removes what a killed one left behind.
