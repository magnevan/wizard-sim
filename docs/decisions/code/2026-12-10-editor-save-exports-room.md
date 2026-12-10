---
status: accepted
date: 2026-12-10
topic: Content pipeline
---
# A map editor save re-exports the sim's room, in the compile worker, writing only what changed

**Context.** After a save in the map editor the sim's room was stale until `python tools/kit/room.py <scene>` and `npm run content:build` were run by hand, so `npm run content:check` failed and the game played the old walls ([#35](https://github.com/magnevan/wizard-sim/issues/35)).

**Decision.**
- `SceneStore.save` (`game/packages/client/map-editor/store.ts`) runs an `afterSave` hook after every save, dirty or not; the plugin passes `roomSync` (`map-editor/room-export.ts`).
- `roomSync` acts only on a scene that already has `game/content/generated/rooms/<scene>.room.json`: it asks the long-lived compile worker (`tools/kit/worker.py`, request `{room: name}`) to run `room.py`'s `export` on the saved file, then folds the rooms into `packages/sim/src/rooms.gen.ts` in-process with the content package's own `loadProject`, `compileProject` and `emitModule` (what `content:build` runs).
- Both files are written only when their text (CRLF read as LF) changes.

**Why.** The worker already has `compile.py` and shapely loaded, so an export costs only its own compile (measured on the dev machine: the practice ground under 1 s, the court about 7 s, the infirmary about 12 s) and no Python start. Exporting even on an unchanged save keeps the room in step with a building edited since, which the scene file's hash can't see. Writing only on change keeps an unchanged save out of git and leaves Vite's watchers (and the game's pages) alone.

**Rejected.** Spawning `python tools/kit/room.py` and `npm run content:build` per save (two process starts, and `content:build` rewrites the module every time); exporting every scene (a scratch scene with no room file would grow one, and `content:check` would then want four starts in it); exporting only when the scene's hash differs from the room's (misses building edits).

**Consequences.** A save of a room scene takes as long as its export. A scene becomes a room by running `room.py` on it once; after that the editor keeps it in step. The build's room module is written from the dev server's process, so a content package change needs the dev server restarted to be picked up by it.

**Record.** [#35](https://github.com/magnevan/wizard-sim/issues/35) · [map editor README](../../../tools/map-editor/README.md).
