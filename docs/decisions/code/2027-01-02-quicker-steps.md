---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# A step, and a new match in a room that was played before, cost less for the same result

**Context.** A sweep for slow places profiled the tests and some scripted fights. Three things stood out.
- **The enemies' field** (`nav.ts` `dijkstra`, `markOut`) was a third of an online match's work in `netplay-outage.test.ts` and 5 to 17% of most fights. A page that replays ticks for a friend's late input pays it again.
- **A new world worked out its room's ground from scratch** (`terrain.ts`, `flow.ts`): 0.1 s in the opening and up to 1.6 s on a kept story land, nearly all of it finding which way the water runs. It was paid for every restart and every test, except that the last land's water was remembered.
- **A room's markers were looked up by going through the list**, hundreds long on a land, many times a tick.

**Decision.** The same answers, worked out with less work:
- `dijkstra` reads each cell's four straight neighbours once, and takes a diagonal only between two of them that are open. `markOut` first looks whether the flood missed any cell on the window's edges, and stops when it didn't.
- `terrainOf` keeps the last four rooms' terrain, and `currentOf` the last twelve rooms' water (a megabyte or two each).
- `settle` counts a missing neighbour as the cell itself, so its loops ask nothing.
- `markerOf` keeps the last six rooms' markers by name, and `taleOf` the last land's story.

**Why it is safe.** No state changes: every golden hash and mode hash trail is as it was, and hashes taken every 50 ticks over scripted fights in six rooms match the old code's. The water of all 23 kept lands is the same to the byte. `nav-field.test.ts` holds the field to a plain reading of its rules.

**Measured** in node, in the cloud (mean of a step after the first 300): the court with four wizards 0.35 to 0.24 ms, the river crossing at wave 8 1.67 to 0.9 to 1.2, the opening 0.52 to 0.44. The slowest land's water 1.63 to 0.75 s, and a second match there none.

**Rejected.** A better solver for the water (multigrid, a looser end): it would change the current a little, and with it every match and drawing on those lands. Keeping every room's terrain: the old marks for walking (`nav.ts` `rocks`) already keep four, and a wide land's is some megabytes.

**Consequences.** Worlds of one room share their terrain, its scratch included: what a query found (`Terrain.out`) is gone after the next query on any of them. What is kept beside a terrain between matches (the marks and ways in `nav.ts`, where the ox fits) must have every tunable number it is worked out with in its key: the wall thickness can be tuned, and a page that kept the ways of its last match would otherwise walk its enemies differently from a friend's. Terrain was always read-only; a test that wants other ground gives its world a terrain of its own, as before.
