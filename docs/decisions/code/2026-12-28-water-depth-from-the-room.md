---
status: accepted
date: 2026-12-28
topic: Sim and determinism
---
# How deep water is follows from the room; only its ice is state

**Context.** Wading needs a depth at every point of water, falls that can be climbed, and ice that is saved, hashed and rolled back.

**Decision.** `Mode.wades` turns it on for the trip's rooms. `createTerrain` then works out, once a room, two bytes a floor cell: `depth` (how far from the shore, up to `WADE.deep`) and `churn` (within `WADE.foot` below a fall), and leaves the banks between water and walked ground out of the wall grid. Rooms without the flag get empty arrays and keep their banks. The ice is `SURF.floe` in the floor's live cells, as the harbor's is, so lying ice needs no new state. (A river's current, and the pieces of ice adrift on it: [one current](2026-12-28-one-current.md).)

The way-finding field gives water a cost and floods dry ground first, so bodies keep to bridges where one is near; ice that lies counts as floor. The client draws a wader lower by the same depth (`view3d/wade.ts`) and stands it on the drawn bank (`bankAt` in `world/kit-river.ts`), which is lower than the floor there.

**Why.** Derived values can't drift apart between two machines, and a rollback has nothing extra to copy. On the kept wide land (596 x 1010 u) it covers 123,245 cells of water.

**Rejected.**
- Depth from the room's file: every kept and dealt land would need laying again, and it says nothing the outline doesn't.
- Falls as one-way edges: on that land 29,341 cells of water one could get into had no way back to dry ground. With the climb there are none that one can walk into. A Blink can land in a pool shut in by cliffs (that land has one 4 u from the path, 15 cells), and only another Blink leads out.

**Consequences.** A land laid later with ground that closes a pool off from every shore would trap people. `test/wade.test.ts` checks a made room only.

**Record.** [design/2026-12-28-wade-and-freeze](../design/2026-12-28-wade-and-freeze.md).
