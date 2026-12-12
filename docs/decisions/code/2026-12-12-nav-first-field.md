---
status: accepted
date: 2026-12-12
topic: Sim and determinism
---
# A wizard with no nav field yet gets one at once, told from the field itself; the room rock is kept for the last four rooms

**Context.** Issue #119, from the review of [the staggered seats](2026-12-10-nav-field-bucket-queue.md). A fresh world's `nav.field` is all 0, and seats 1-3 first rebuild theirs 4, 8 and 12 ticks in. Until then an enemy chasing one of them with no clear line read the all-0 field as "a way, and no cell nearer than mine": it walked to the centre of its own cell and stood there (`steer` in `game/packages/sim/src/nav.ts`). The same held after `replaceWorld`, after a new Survive run (`restartRun` copies a fresh world over the old one, the tick carrying on), and for up to 17 ticks after a seat joined mid-run. The issue's second point: the room's rock marks, kept outside state, held one room, so two worlds stepping in turn re-marked the rock at every rebuild.

**Decision.** In `nav.ts`:
- `tickNav` builds a field out of turn for any active wizard whose field has never been built (`unbuilt`), then the seats take their staggered turns as before. It runs after the seats (where a join happens) and the mode's director (where enemies spawn) and before the enemies, so nothing steers by an all-0 field.
- `unbuilt` reads the field: a built one is 0 at its wizard's cell alone (every step costs 10 or more; unreached cells are `INF` or `OUT`), a never-built one is 0 all over, so the seat's first two cells both at 0 mean never built. No new state.
- `terrainRock` keeps the marks of the last four rooms (terrain object, grid and wall thickness), oldest out first.

**Why.** The first field must come before the first `steer`, and "first" has to follow from state alone so a restored snapshot, a resimulated tick and a straight run agree; the field already says it. The cost is one tick with up to four fields, once per world: measured in node with four wizards (a probe stepping `tickNav`), the court's first tick resimulated takes about 2.7 ms against 0.75 ms for the worst later tick, and a truly fresh world's first tick about 10 ms either way, most of it marking the room's rock once. Every later tick still builds one field at most (`nav-first-field.test.ts` pins both).

The rock: a rollback restores and resimulates the same world object, so its marks were always found and it cost nothing there. Two worlds in turn did pay: 900 steps of two four-wizard court worlds took about 2.0 s alternating against 0.45 s for one world (each rebuild re-marked 1,562 segments, about 7 ms); with four kept, 0.42 s.

**Rejected.**
- Building every seat when `clock` is 0: a new Survive run and a mid-run join start at other ticks.
- A "built" flag per seat in state: says the same as the field does, and a new buffer changes the snapshot's shape (every hash, and recorded benchmarks stop loading).
- A `WeakMap` from terrain to its rock marks: the purity test bans maps in the sim, rightly, and four entries cover what steps in turn in one process (a match's peers in a test).

**Consequences.** Runs with enemies chasing seats 1-3 round rock in a world's first 12 ticks play differently (they move at once). The golden hash is unchanged; of the mode trails only `survive-long`'s entry at tick 6600 moved, the tick its new run starts (seat 1's field is there 4 ticks sooner), and the trail is the same again from 6900. A seat whose wizard is away for a while and comes back keeps its old field until its next turn (at most 0.3 s), as before: only a field never built counts. More than four worlds of different rooms stepping in turn re-mark the rock again.

**Record.** [Issue #119](https://github.com/magnevan/wizard-sim/issues/119).
