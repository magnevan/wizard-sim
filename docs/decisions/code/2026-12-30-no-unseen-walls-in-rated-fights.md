---
status: accepted
date: 2026-12-30
topic: Sim and determinism
fights: [glade, timber, verge]
fights-line: The invisible walls beside the road are gone
---
# The rated fights' ground is opened as its room is loaded

**Context.** The room for rated fights is the trip's, whose walkable ground is a band along the road. Beyond it the turf goes on just the same, but nobody can walk there. On a road you seldom notice; in a fight the user was held against it: "The difficulty largely came from invisible walls that trapped me in."

**Decision.** `withOpenGround` (`game/packages/sim/src/open-ground.ts`) runs as the challenge room is loaded. Round the glade, the timber yard and the verge it opens everything on the place's own shelf, 34 u to each side and 24 u up and down, draws the outline of rock again there, and gives trunks to the 26 trees that stood in the closed ground. A step to another shelf still stops you, and there a bank with stones is drawn.

**Why as it is loaded.** The room's own module holds only what differs from the trip's. With this ground in it, it would be another 750 KB to download. The room's hash doesn't cover the change, as with the tree of `hunter-tree.ts`; peers of a match run the same build anyway.

**Why not in the trip itself.** The trip's other walls lie beside its roads, and its scene was made before the brush that marks them on newer lands. That is a bigger job, and new lands don't have the problem.

**What keeps it right.** `open-ground.test.ts` holds the outline to the grid, and the list of trees to the scene's.
