---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# A game master's moves on the trip refuse for themselves

**Context.** A live game master is to change the land ahead while people play: bring a fight back, take it out, make it bigger or smaller, add one. The moves travel in a player's input ([cheats](2026-12-22-cheats-in-the-input.md)), so they need small arguments, and every peer has to come to the same answer.

**Decision.**
- `moves` in `trip.ts` has `reset`, `skip`, `scale` and `add`. Each says whether it did anything, and decides that inside the sim: never in a fight, never where a wizard could see it (`MOVES`). Whoever sends a move needs no rule of its own.
- All they change is in `w.trip`'s pools: a size per stop, and for each added crew its spot and its kind.
- A bigger stop gets what more friends would have brought, and a smaller one loses goblins and keeps its leaders. So a size needs no list of its own.
- A crew is added at one of the road's own `way-<n>` markers, not at a point. The test walks to every crew at every free spot, so none can be out of reach, and spot and crew fit in one byte.
- `help` has whoever runs for help fetch one of the added crews besides his own, or keeps everybody from running. It rides on the runner ([goblins with jobs](../design/2026-12-25-goblins-with-jobs.md)), so the players can always stop it. An added crew has no runner until help is sent to it: then its last one runs to the next road marker. Those fetched come in out of sight, run to where he ran from, and fight from there. `scale` keeps the help and `help` keeps the size; `reset` and `replay` drop it.

**Rejected.** A free position: a point in a house or over a cliff makes a fight that can't be finished, and generated land has many.
