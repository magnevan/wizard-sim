---
status: accepted
date: 2026-12-15
topic: Content pipeline
---
# The opening is one scene composed from its places at build time, loaded once

**Context.** The user wants the opening seamless (no loading between places; [design record](../design/2026-12-15-seamless-world-slice-first.md)), and chose to load the whole slice once for now rather than stream (2026-12-15, decision card in the streaming thread). Places are built as separate kit scenes. The 3D renderer holds one scene at a time: the ground map (grass, worn paths), the laid stones and the ground cache are page-wide, in world coordinates.

**Decision.** `tools/kit/compose.py` writes `tools/kit/scenes/opening.scene.json` from `tools/kit/worlds/opening.world.json`: the grey walk (`district`) with each place's scene set in at the corner nearest its district centre, raised by `dz` so its gate meets the district there. A place's `outside` terraces (its own surroundings) are left out so the grey walk's ground shows; `under`, `keep` and `heights` tidy the joins (the stand-in's leftover floor, a road whose flight lands in the place, water at the district's sea level); lone corners and saddle cells on a place's border are settled by rule. A place's dressing with no area of its own is held to the place's rectangle (in its own scene it dressed the whole scene, which here is the world), an object on a terrace left out is left out with it, and a grey-walk marker and its `-at` target (a lookout and what it shows) are kept or dropped together. Markers are renamed `<place>--<id>`, other ids `<place>.<id>`. The result is an ordinary scene: `compile.py opening --room` draws it and `room.py` makes the sim's room from it, so the art and the walls the sim walks come from one source. The game loads it as the room `opening` (`#opening`).

**Why.** Every subsystem that is per-scene today (ground map, stones, bake, lamps, the room export) works on the composed scene unchanged; making the renderer hold several scenes at once is the larger job the user put off. Composing scenes rather than compiled data keeps one format to shift (corners and object points), not the compiler's many outputs. `compile.py` and `room.py` now round a drop to 6 places, so a 0.3 m kerb raised by `dz` stays a kerb.

**Rejected.** Composing the sim room at load from the places' rooms (built first, in `sim/src/places.ts`): the art couldn't follow, so sim and scene would disagree at the seams. Merging the places' compiled `kit-*.json` in the client: a dozen coordinate fields across formats the compiler owns. True streaming now: the user chose to load once first.

**Consequences.** The court sits 1 u east of its district centre: its armillary falls between corners on the lattice the grey walk uses. The places' edges open wherever their ground meets the grey walk's at one height (the court's north side, not only its gates), so the walk is looser than the places' own rooms until the grey walk is shaped round them. Shipped weight grows: the room adds about 3 MB to `rooms.gen.ts` and the scene 1.7 MB of kit data plus 3.3 MB of stones (the `district` room can leave the shipped build once nobody needs it). A place's mode (its lesson) doesn't run in the opening yet. Revisit for streaming when load time or memory says so.

**Record.** [The streaming plan](../../explorations/2026-12-15-world-streaming.md).
