---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The harbor's bay is a region of the map, and shares the grey room's ice

**Context.** The rules for a bay that freezes, melts and breaks up were tried in a room of their own (`#ice`), which knew its bay as a few boxes. The opening's bay has a shore that isn't a box, and the kit compiler merges water of one height, so nothing in the compiled room said which cells are the bay.

**Decision.** The bay's terrace is a region of the room, `bay`, with walked water: the cells of that region on the room's lowest ground are the bay. `ice.ts` holds everything about the ice and the gusts and asks for an `IceSite`: where land is, where a gust starts and how far it runs, and one byte a cell for the bay. The grey room makes one from its boxes, the harbor one from the region, once per room. The harbor's own fight is a layer over the opening (`withHarbor` in `harbor.ts`), like the yard on fire. Every place in it is counted from the marker `cold-well`, so the quay can move in the scene without a number changing.

- **Bay edges are low cliffs** that stop a body, with three landings: two flights at the quay and the causeway's end. A goblin has to swim to one of the three. A wizard in the water is carried to the nearest edge of the quay, the causeway or the ice, and stays "on the way out" by a timer, not by distance, or they would stick to the quay's wall.
- **In the south the sheet ends** in a ragged edge (`thinFrom`). Past it the bay is always water: the ice covers the bay in front of the store, and the causeway, its gap and the islet lie in open water. The lighthouse's rock counts as no land for the water to put anybody on until the store is calm (`cutOff`), and a wizard is put back where they went in (`dryX`, `dryY`) before any nearest edge is looked for ([since the way over](../design/2026-12-23-the-lighthouse-rock.md)).
- **The ice is drawn before the water.** The water's waves heave above a flat sheet, so with the harbor frozen the water is drawn first and writes no depth.

**Rejected.** A second copy of the ice rules for the opening. A mask painted by hand: it would drift from the scene. Cliffs with no landings and a climb anywhere: goblins would come up all along the quay, and nothing would bunch them up for Cold.

**Consequences.** Cold on the harbor's open water lays ice you can stand on, as in `#ice`, before the crossing to the lamp tower has been built. A goblin on the ice or in the water still takes the straight way.
