---
status: accepted
date: 2026-12-14
topic: 3D view
---
# The sim tags a wall's end with an event, and both a break and a wall running out shed debris

**Context.** The stand-ins (`game/packages/client/src/view3d/fx/standins-notes.ts`) told a stone or ice wall's end from any other burst by its size: `amount === 0.8 || amount === 0.5`, the literals in `walls.ts` `damageWall` (hp ran out) and `structures.ts` (life ran out). Change either and the debris (`solid-walls.ts` `wallDebris`) silently stops (#141).

**Decision.** The sim names the event: `EV.wallBreak` on the burst when a wall's hp runs out (`damageWall`) or a force field gives way (`structures.ts`, the Shield pool at its floor), `EV.wallExpired` on the burst when a rock or ice wall's life runs out. The stand-ins shed debris for either on a stone or ice wall, and leave a force field's `wallBreak` to `force-field.ts`. Events stay out of the state hash, so the golden hash is unchanged.

**Why.** Debris on expiry stays: the original code matched the expiry burst's 0.5 on purpose next to the break's 0.8, and a rock wall that has crumbled over its last seconds (or an ice wall that has melted down) would otherwise vanish at a stroke. Taking it away is a visible change, so it waits for the user; two tags keep that a one-line change in the view.

**Rejected.** One tag for both: the view could then no longer drop expiry debris without a sim change. Matching the wall slot gone at the burst's middle alone (`brokenWallAt`, removed): it can't tell a break from an expiry or from another burst at that point.

**Consequences.** Anything else that ends a wall with a burst should carry one of the two tags. If expired walls should fade without debris, drop `EV.wallExpired` from the stand-ins' check.

**Record.** Issue #141; PR #139 (the faceted walls and their debris).
