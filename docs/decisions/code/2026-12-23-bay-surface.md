---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# A bay that freezes and melts is one flag and the floor's live cells

**Context.** The harbor's test room (`#ice`) needs ground that changes during a match: a frozen bay you walk on, the same bay as open water, ice a wizard lays over it, and holes a wizard melts in it. Until now no ground changed. The bay is thousands of cells, and rollback saves and replays the whole state every tick.

**Decision.** The map says which cells are bay, and they stay walkable. Two things say what a point of it is: one flag for the whole bay (frozen or open), and the few cells that differ from it, kept in the floor's live cells beside puddles and flames as two more kinds, `SURF.floe` (your ice on open water) and `SURF.hole` (a melted hole in the sheet). Every cast that carries Cold or Fire reaches them through `touchBay`: a placed circle by the floor it lays, a ring, spray, burst, healing spring, field of caltrops or landing shard through `castOnBay`. Water is a rule on whoever stands in it, not a wall: a goblin swims slower, a wizard is carried to the nearest edge.

**Why.** Live cells are already saved, restored, hashed and aged for rollback, and a tick visits only the lit ones. Measured on the build machine, 256 lit cells (a path right across the gap) with four wizards on it add about 0.04 ms to a tick, and four sprays held at once about 0.15 ms more. Walkable water means walking in, being knocked in and teleporting in are one rule, and the goblins' routes never have to be built again.

**Rejected.**
- Collision that comes and goes with the ice: the routes and the wall caches would be rebuilt with every cast, and a body standing where a wall appears has to be pushed out.
- A second grid for the bay: another array to save every tick, the size of the map.
- Ice that stays for good: the way over would only have to be laid once, and friends could leave each other nothing to do.

**Consequences.** A goblin on the frozen sheet or in the water takes the straight way and never walks round by land. That suits this fight. An enemy that should avoid the water needs its own rule.
