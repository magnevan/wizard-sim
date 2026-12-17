---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Fight grounds: a floor of their own, frayed at the lawn, calm in the middle

**Context.** The opening's four fight grounds (`t-fight-ward`, `t-fight-battery`, `t-fight-harbor`, `t-fight-cliff` in `tools/opening-paper-map/greybox.py`) were plain `sand`. This had three effects (ground audit, lines 1, 5 and 6):
- Each read as one flat sheet of beach, with the tile's painted ripples.
- Each met the lawn in a ruled straight line, because the lawn counted the sand as hard ground and drew a paving fringe against it.
- No way in left a mark on them.

Encounters and spell effects land on these floors, so the middle has to stay flat, clear and low in contrast.

**Decision.** A floor material `arena`, drawn by the sand's tile through its own shader path, `groundArena` (`lab/kit-ground.ts`). It adds no scene nodes or meshes.
- **Middle.**
  - The tile's ripples are calmed toward the tile's mean.
  - A broad drift over 12 to 25 u gives damp, cooler stretches and sun-bleached ones, about 10% apart in value.
  - A faint mottle of about 4 u lies over it.
  - The drifting leaf shade falls on it at the paving's strength (`view3d.ts`: `arena` joins the grass floors in the drift mask).
  - Nothing stands on the middle: no stones, tufts or rings.
- **Lanes.** `arenaLanes` finds where walkable hard ground meets the arena, which marks each way in. From each one it wears a lane into the map's R channel, tapering and fading toward the centre.
- **Edge.**
  - The arena cells' dirt-map A holds the distance to the lawn. Within it, the lawn's own mean colour (`grLawnMean`) wanders in over about 0 to 3 u, as fingers, islands and loose tufts.
  - Field stones lie only in a margin band 3 to 6 u in.
  - On the lawn side, an arena is soft ground, so it gets no paving fringe.
  - Long grass is grazed short toward the arena, and the existing `marginGrass` tufts run along both sides of the line.
- `compile.py` `CLIFF_FOOT` includes `arena`, so a cliff over a fight ground keeps its sandy foot.

**Why.** The whole recipe is a rule on the material. Any floor given `arena` on any map gets the same frayed edge, lanes and calm middle, and nothing is placed by hand. Drawing it in the ground shader and the batched margin grass keeps the scene's node, mesh and draw-call counts as they were. Main runs at 10 to 20 fps on Magne's laptop, so that matters.

**Rejected.**
- Grass edge pieces or decal meshes along the line: they add meshes, and a piece-built edge repeats.
- Trodden rings in the middle: a fight's spell marks need the floor clean.
- Keeping `sand` and keying on the level name: other maps' fight grounds would not get it.
