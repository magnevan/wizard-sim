---
status: accepted
date: 2026-12-28
topic: Sim and determinism
---
# One current for the rules and the drawn water

**Context.** The drawn rivers already ran: `world/kit-river.ts` solves which way each water flows. A wader being pushed, and ice drifting off, have to go the way the water is seen to go, and the sim can't read the drawn scene.

**Decision.** The solver moved to the sim (`game/packages/sim/src/flow.ts`, exact operations only). `currentOf(room)` runs it once a room on the room's own water, 1 u a cell. The drawn water runs it on its own rounded shores, but takes the ways in and out that the sim found. A bridge is found by its rails: the room's file doesn't name the water under a deck.

The ice is worked on every sixth tick, over the live ice cells only, sorted first, since the list's order differs between peers. How worn a cell is goes in the two spare bytes of its record in the floor's live cells. The drifting pieces are 40 slots in `w.rafts`, corners in sixteenths of a unit, about 4 KB a snapshot, and only on a land with water to wade. The plates have no state: each cell belongs to the nearest of a scatter of middles hashed from their place, and the ice's shader draws the cracks by the same hash.

**Why.** Run apart on the same land, the two grids disagreed on whether the biggest river ran at all: one arm was 4 u wide on one and 10 on the other, which decides between a stream's end and a spring. The ways in and out are the only such choices, so sharing those is enough.

**Rejected.**
- The current in the room's file: every kept and dealt land would need laying again.
- The pieces as floor cells that move a cell at a time: they jerk, can't turn, and carry nobody smoothly.

**Consequences.** A sheet that touches no bank waits 0.8 s after the last Cold on it, counted in the wear's top range, over the value at which a plate gives, and wiped if the sheet reaches a bank: cut at once, a held spray made ten crumbs a second and never a floor. Fire clears a cell's thickness and wear with its ice, because a snapshot keeps nothing of an empty cell and a restored peer would differ. When all 40 slots are taken, a piece somebody stands on is the last to be given up. Working out the current adds up to 0.7 s to the first load of the largest kept land (596 x 1010 u), once. Change the plates' hash in `rafts.ts` and in `view3d/wade.ts` together.

**Record.** [design/2026-12-28-wade-and-freeze](../design/2026-12-28-wade-and-freeze.md).
