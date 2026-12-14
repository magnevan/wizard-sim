---
status: accepted
date: 2026-12-12
topic: Tools, checks and tests
---
# The scripts start vite as node itself, so stopping it ends the server

**Area:** `game/scripts/serve.mjs` (`spawnVite`, `startPreview`), `game/scripts/lab-page.mjs`, `game/scripts/profile.mjs`

## What

`spawnVite(args)` runs `node <vite>/bin/vite.js ...args` in the client package, with no shell and no `npx` in between. Its `stop()` kills that one process (`taskkill /T` on Windows), and also runs when the script's process exits, so a script that throws on the way doesn't leave its server behind. `startPreview`, `startLab` and `profile.mjs` start their servers through it.

## Why

The scripts used to run `npx vite ...` with `shell: true`. On Linux and macOS `child.kill()` then ended only the shell; `npm exec` and vite lived on holding the port, and the next script failed with "Port 4187 is already in use" ([#121](https://github.com/magnevan/wizard-sim/issues/121)). Windows didn't show it, because `taskkill /T` ends the whole tree.

## Trade-offs

- Rejected: keep the shell, spawn it `detached` and kill the process group (`process.kill(-pid)`). It works, but a detached group also stops Ctrl+C in the terminal from reaching the server, and the shell bought nothing: vite's own `bin/vite.js` is found through the client package.
- Left as they are: `fx-sheet.mjs`, `perf-sim.mjs` and `profile.mjs` also run vite's `createServer` inside their own process, which ends with them, and `profile.mjs`'s `npx vite build` (`spawnSync`) runs to its end, so none of these leaves a server behind.
