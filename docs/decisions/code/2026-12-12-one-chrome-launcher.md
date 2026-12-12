---
status: accepted
date: 2026-12-12
topic: Tools, checks and tests
---
# Every script launches Chrome through one function, without the sandbox when it can't start

**Area:** `game/scripts/serve.mjs` (`findChrome`, `sandboxArgs`, `launchChrome`), every `game/scripts/*.mjs` that opens a page, `game/packages/client/map-editor/plugin.ts`

## What

`launchChrome(opts)` is `puppeteer.launch` with the Chrome `findChrome()` found and `sandboxArgs()` put ahead of the caller's arguments. The scripts and the map editor's hidden page call it instead of `puppeteer.launch`; `chrome()` (the plain `--dump-dom` runs of `check:browser`) uses the same two helpers.

- `findChrome()` looks at `$CHROME`, the usual Windows, macOS and Linux installs, then Playwright's Chromium: `$PLAYWRIGHT_BROWSERS_PATH`, `/opt/pw-browsers` and `~/.cache/ms-playwright`, each as a `chromium` link (the cloud image has one) and as `chromium-<rev>/chrome-linux64/chrome`, newest first.
- `sandboxArgs()` gives `--no-sandbox` when the process is root on Linux, or `CI` is set. Otherwise nothing.

## Why

A cloud session runs as root in a container whose only browser is Playwright's Chromium. Chrome refuses to start as root with its sandbox on, and 24 launch sites each passed their own arguments, so the flag had to go in one place or in all of them ([#121](https://github.com/magnevan/wizard-sim/issues/121)). Until now a session needed `CHROME` pointed at a wrapper script that added the flag.

## Trade-offs

- Without the sandbox a page that broke out of the renderer would have the user's rights. These runs only load our own build or dev server, in a throwaway container or CI runner. On a desktop, where the user isn't root, nothing changes.
- Rejected: `--no-sandbox` always. It would drop the sandbox on the user's own machine for no gain.
- Rejected: the flag in each script. The next script would forget it, as the editor's hidden page did.
- `prototypes/02-realtime-3d/scripts/bench.mjs` keeps its own lookup: prototypes stand alone.
