---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The keeper's stone lends a real ward, kept up by a seat nobody has

**Context.** The [old ward stone](../design/2026-12-23-the-keeper-in-the-fire.md) at the Water well gives whoever stands on it a Fire ward, and the keeper on it has to look warded too. The wards' look is being reworked.

**Decision.** The stone adds a ward to whoever stands on it, beside those they wear (`wards.ts`, `old-stone.ts`), with `wardBy` -2. So every rule and every drawing that knows wards knows this one, and it needs no state: a ward kept up by -2 is the stone's, and is taken back off the stone. -1 is taken: it means any other ward nobody keeps up (Survive's charm). A ward without a keeper wears out by its hits, so the stone makes its own whole again every tick. The keeper is scenery, not a body, so the ward drawing (`fx/ward.ts`) takes a short list of others to dress (`Warded`), in the same surfaces.

The burnt ground under a floor fire is a sheet with a point every 0.5 u. Over steps finer than that it showed only between them, in stripes, so the well's round of steps is left clean (`BARE_STEPS` in `fx/fire-floor.ts`). The flames still lap at it. The black ground that stays round the well and in front of the stone is a sheet of its own (`view3d/basin-scorch.ts`), since a floor fire's char is only where it burns.

**Trade-off.** `BARE_STEPS` is one circle for the whole game. A second round of steps in a fire needs a list.

**Rejected.** A copy of the ward's look for the keeper: it would fall behind the real one. The bed drawn from the depth picture, right on any steps: it changes every floor fire for one place.
