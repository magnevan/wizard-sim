---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# A whole road of generated land is one kit scene, and its places are data

**Context.** [One camp](2026-12-25-a-generated-camp-as-a-room.md) had been cut out of generated land by hand-picked numbers. A trip needs a long road with several places on it, from any seed.

**Decision.**
- `tools/wilds/route.mjs` finds the road in a land and says which seeds have a good one (long, and mostly across the screen, where a player sees furthest). `tools/wilds/trip-scene.mjs` cuts the ground along it into level stretches 1.5 m apart, joined by straight ramps that lie along x or y, and stands the places on it. Land to playable room takes about 15 s.
- The sim (`trip.ts`) reads only markers. A place of goblins is a row in `STOPS`: who stands at which marker, in which crew, and how near you wake them. Each place is laid when somebody comes within `TRIP.lay`, so only the bodies near the party exist.
- `moves` (`reset`, `skip`) change a place the party hasn't reached. They are the first of a game master's moves.
- A house's room is its real plan, not a circle. With circles a house stood across the road and another shut in a lamp, and nothing in the build said so. `trip.test.ts` now walks every leg of the road and up to every lamp and person on the room's own way-finding.
- All of a mode's state goes in `Mode.pools`, or a rollback doesn't put it back and players' worlds part. The camp's room lacked it, and has it now.

**Rejected.**
- One terrace per bend of the road: ramps only join level ground along x or y, so the road bends to meet them instead.
- A second scenario's worth of code per place: the camp, the ambush and the raid share all of it.

**Consequences.** The land is still laid before the match, by Python. Making it as you play needs the compiler's work in the game.
