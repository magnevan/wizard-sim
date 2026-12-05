---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Shared effect math, one tick-record list, sim-walk helpers and a View3D teardown

**Context.** The last four issues filed during the spell-effects structure pass ([the earlier follow-ups](2026-12-05-fx-structure-follow-ups.md)): #82 to #85.

**Decision.**
- **Shared math (#83).** `fx/math.ts` holds `hash` and `V3`. About twenty effects imported them from `lightning.ts`; the move was done with `scripts/move-decls.mjs`. The private copies of `hash` in `ice-stream.ts`, `ice-bodies.ts`, `ice-spikes.ts` and `beam-lightning.ts`, and of `V3` in `beam-core.ts`, `beam-lightning.ts` and `standins-batch.ts`, now import it. The function is the same, so the effects draw the same.
- **Tick records (#85).** `fx/tick-list.ts` has `TickList<R>`, records kept by their sim tick with `prune(tick)` (kept for `keepFor(r)` seconds), `rewind(tick)` (a record's `cast ?? tick`) and `reset()`. `BurstList` extends it (and adds `live(t)`). `RingTracker`, `LightningFx`, `Infusion` and `StandinNotes` keep their records in one. Each keeps its old span, so nothing lives longer or shorter than before.
- **Sim walks (#84).** `from-sim.ts` adds `inFlight(w, j)` (alive and not waiting), `liveZone(w, k, type)` and `zoneKey(w, k)`. The missile walks in `ice-stream.ts`, `earth.ts`, `standins.ts` and `isLifeSeed` use `inFlight`; the caltrops, rain and spring walks use `liveZone` / `zoneKey`.
- **Teardown (#82).** `View3D.dispose()` frees the spells (`Spells3D.dispose()`), the bodies, the kit scene (`KitScene.dispose()`), the ground bake and the renderer, and removes its canvases. `main3d.ts` calls it on `pagehide` when the page is not kept in the back-forward cache.

**Why.** A copied loop or helper can drift from its siblings without any error, and a shared one can't. The page has one `View3D` for its whole life: a room switch and leaving a match reset it (`Spells3D.reset()`) and load the next scene in place. So the page going away is the only point where the view ends.

**Rejected.**
- Disposing and rebuilding the spell effects on every room switch or match leave. Every effect's shaders would compile again (the loading screen's "Preparing the spells"), and the effects don't depend on the room.
- Moving `ice-stream.ts`'s own records onto `TickList`. Its records are pruned by the time each puff was made (not by tick), with a sorted fast path and a cap (`MAX_REC`), so a shared list would need all three as options for one user.
- `standins-notes.ts`'s extra guard against records from after the current tick when pruning. A rewind already drops them, and `selfAge` checks the tick itself.
- One reader for every effect's walk of `w.bodies`. Each effect reads different fields per body, so the shared part is the loop itself.

**Record.** Issues #82, #83, #84 and #85.
