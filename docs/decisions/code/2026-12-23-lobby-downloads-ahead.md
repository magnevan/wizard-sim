---
status: accepted
date: 2026-12-23
topic: Build and deploy
---
# The lobby downloads the game while people gather

**Area:** `game/packages/client/src/lobby-ahead.ts`, `src/lobby-page.ts`, `vite.config.ts` (`gameFiles`), `game/scripts/download-size.mjs`

**Context.** The game's files (51 MB for the opening, code/2026-12-23-smaller-download) began to come only when the host pressed Start, though everybody has usually sat in the lobby for a minute or more by then.

**Decision.** The build writes `dist/game-files.json`: the game's code and the art every room loads, and each room's own. Once the lobby's wizards are up, `Ahead` fetches the list for the picked room into the browser's cache, four files at a time at low priority, and stops asking when the game starts. A changed pick must stand 2.5 s before its files come, so trying the cards doesn't download every place. Skipped on the dev server (no list), with the browser's data saver on, and with `?norender=1` (the lobby's tests).

**Measured** (built game, a 20 Mbit/s line, software drawing): with the wait used, Start fetches 50 files and 0.6 MB. The lobby's frames were the same with and without the downloads (median 93 to 95 ms against 90 to 91).

**Rejected.** `<link rel="prefetch">` (Safari ignores it). Building the scene in the lobby too: it would freeze the page the wizards stand in.

**Consequences.** The list is worked out from the scenes and a few folders, not from what the game asks for, so it can drift: a file it lacks just loads at Start, as before. `node scripts/download-size.mjs --room opening` says how much of the room's download it covers. It also names about 9 MB the opening asks for only later (vines, soldiers, goblins), which then don't load mid-play.
