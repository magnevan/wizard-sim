---
status: accepted
date: 2026-12-27
topic: Sim and determinism
---
# Villagers' lines live with the villagers, not in the opening's list

**Decision.** What a villager says is data in `HOMES` (`sim/src/villagers.ts`), with who says it, for how long, and what goes with it (a gesture, a gift). How far each home has got is in `w.folk`, two small arrays, and the client asks `folkLine` for the line to show, in the same speech box as the opening's.

**Why not `w.talk`.** Its arrays are as long as the opening's list of lines and places, so a line added there changes the opening's world and every hash of it. It also says each line once in the whole match, and a land has its own couple with their own names in the text.

**Moving about.** They only walk where they can see to go, by the yard's middle if the house is between. A search for the way round would run over the whole land.

**The door.** The house models are built shut, so an open door is drawn over it: a lit doorway and a leaf. Its place is measured on the hut's model (the doorway is 1.6 u inside the ground before the step), not taken from the building's plan, which is wider than the walls that are drawn.

**Rejected.** A mode of their own for each stop: all of it but the lines and places is the same for whoever comes next.
