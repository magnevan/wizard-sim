---
status: accepted
date: 2026-12-15
topic: Sim and determinism
---
# A world of places is composed into one room when the sim loads, and the sim never streams it

**Context.** The opening is to be one seamless world (the user's decision, [design record](../design/2026-12-15-seamless-world-slice-first.md)), but its places are built as separate kit scenes, each compiled to its own room. Rollback needs every peer to hold the same collision at every tick, and the grey district already showed that one 746 × 466 u room plays fine in the sim (its rock lives in `world.terrain`, outside `buffers()`).

**Decision.** `packages/sim/src/places.ts` lists a world's places (`OPENING`: the room each one is, its district centre, its seams) and `composeRoom` builds one `RoomDef` from them at load: the stand-in room (the grey district) with its rock, props, markers and cells inside each place's rectangle replaced by the place's own, the place's markers and regions renamed `<place>:<id>`, and each seam's mouth cut through the place's outline, from its gate marker out to the place's edge, walled along both sides where the place has no floor. `world.ts` adds the composed worlds to `ROOMS` (`COMPOSED_ROOMS`), so the core, the hash and the lobby treat them like any room. The client draws a composed world on its stand-in's scene for now (`kit-scene.ts` `sceneOf`).

**Why.** Composing at load keeps the shipped data per place (no second copy of 1.4 MB of rows in `rooms.gen.ts`), and holding all collision at once keeps rollback and the snapshot exactly as they are. Only the art is heavy, and the art is the client's to stream.

**Rejected.** Composing at content build into `rooms.gen.ts`: duplicates every place's data in the bundle. Streaming collision in the sim by party position: every peer would have to load and unload on the same tick, through rollbacks, for no gain the sim needs. Cutting seams by moving the places' scenes' floors out to their edges: right in the end (a place built to its footprint meets its seam), but it is the place builders' change; the seam mouth works on the scenes as they are.

**Consequences.** Tiers aren't carried into the composed room (every cliff is plain rock, all the sim reads of them). The stand-in is open ground outside its own walls, so a seam's mouth must line up with the stand-in's road for the join to be tight; the seam check of the map plan's step 2 should test that. A place's mode doesn't run in the composed world yet (it plays as the sandbox) until places hand over by position.

**Record.** [The streaming plan](../../explorations/2026-12-15-world-streaming.md).
