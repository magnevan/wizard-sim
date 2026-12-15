---
status: accepted
date: 2026-12-14
topic: Tools, checks and tests
---
# fx-sheet reuses the server on 5199 only when it serves this checkout

**Area:** `game/scripts/fx-sheet.mjs` (`ours`, `startServer`), `game/packages/client/vite.config.ts` (`labRoot`)

## What

The lab's dev server answers `GET /__lab/root` with the client folder it serves. `fx-sheet` takes the warm `fx-serve` server on 5199 only when that folder is its own client; otherwise it starts its own dev server on the first free port from 5199. `--serve` still holds 5199 only, and says so when another checkout's server is there.

## Why

`fx-sheet` used whatever answered on 5199, so with several worktrees it rendered another worktree's code, and starting its own server then failed on the taken port ([#161](https://github.com/magnevan/wizard-sim/issues/161)).

## Trade-offs

- Rejected: probe `/@fs/<this client>/cast3d.html` and take a 200 as "ours". Vite's file-system allow list reaches past the serving checkout (the main checkout's server served a worktree's files), so it can't tell checkouts apart.
- A server from before this change has no `/__lab/root` (it answers with its HTML fallback), so it counts as not ours: the run starts its own server, a few seconds slower, never wrong.
