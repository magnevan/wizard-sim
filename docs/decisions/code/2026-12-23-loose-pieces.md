---
status: accepted
date: 2026-12-23
topic: Content pipeline
---
# Pieces that stand where no floor is: `loose`

**Context.** The lighthouse's rock is made of models that lean on edges, lie half in the sea and hang over the end of a road. A `prop` stands on the floor under it, at a right angle, and the checks refuse one over water.

**Decision.** A scene object of kind `loose` has its own height (`h`, m) and bearing (0 east, 90 south) and is drawn there, with no check on the ground under it. By itself it stops nobody: the terraces still say where wizards walk.

- `solid`: its footprint blocks bodies as a set piece's does. `low`: shots fly over it.
- `live`: the map keeps its place, but the game draws it (`view3d/harbor-rock.ts`: the lightning's coils, and the rocks on the road), so it can move.
- `floors`: boxes in corners under which the drawn floor is left out, with the steps at its edge, where the model brings its own paving. Walking is unchanged.

A compiled loose piece carries a tiny `up`, the mark the game already had for things that don't stand on the ground.

A flight can say `"style": "rock"`: deep chipped steps cut into the rock, with no cheeks or balustrade (`kit-rock-steps.ts`).

**Rejected.** Terraces cut to each rock's outline: the grid is 2 u, so the rock would end in squares. One model for the whole rock: it couldn't be moved to fit the crossing, and it would be too large to light well.

**Consequences.** The compiler can't tell whether a loose piece floats or sinks, so look at stills. Where it blocks a way, the harbor's tests cross the gap and walk off the rock.
