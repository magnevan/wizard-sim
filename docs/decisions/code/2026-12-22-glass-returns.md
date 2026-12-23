---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The returning glass is one growing wall, placed by the repair's clock

**Context.** The battery's shield comes back from one end over about 15 s and stands 145 u long, out over a gorge ([design](../design/2026-12-22-glass-runs-west.md)). It must block enemies and shots at every tick of that, rolled back, and be cheap to draw.

**Decision.** `sim/src/battery-glass.ts` keeps one TERRAIN-owned barrier segment in the wall pool, whose west end is a pure function of `battery.wellT[2]`, the ticks since X. The only new state is one byte a body, `battery.raid`: none, at a loot spot, or running to a waypoint. The view draws only the stretches of a place's wall the camera can see (6 u each), and levels its foot between the banks where it crosses a gorge. Where the ground steps up, its top climbs to meet the higher stretch, so it reads as one wall.

- A raider is an ordinary goblin with a hold spot or a run spot (`EnemyRules.holdAt`, `restAt`). `inFight` leaves it out, so it neither holds up a step nor goes with a restart. Damage clears its byte, and it is then one more goblin.
- The raiders walk in from the trees while the party fights on foot. The 3D game has no fade to black at the repair to place them behind.
- The glass's light at the well is a lamp of its own over the paving: the wall is 23 u away, past what its real light would reach.
- The coughs, each pane and the jam are notes in the event list (`EV.wellCough`, `glassPane`, `glassJam`). They have no sound: each waits for the user to hear and approve one.

**Why.** Position from the clock can't drift between peers, and one segment costs one collision test where a segment a pane would cost fifteen.

**Rejected.** A wall slot per pane: the pool has few slots, and the party's own walls use them. Growing the terrain: it isn't rolled back.

**Consequences.** Both battery hash trails moved. With the new byte left out of the pool `battery` keeps its old trail and `battery-lesson` parts first at tick 900, when the breath begins, so nothing before it changed. The breath and its coughs run in the sim-only `#battery` room too. The glass and the raiders don't, since that room has no `glass-jam` marker.

**Later.** The clock starts when Fire lights the crystal, not at a press of X. The coughs and the jam are gone, and the glass stops at the `glass-end` marker ([the crystal is a body](2026-12-22-crystal-is-a-body.md)). Since 2026-12-23 it is two segments, one on each side of the ravine, still placed by the clock ([ravine banks](2026-12-23-ravine-banks.md)).
