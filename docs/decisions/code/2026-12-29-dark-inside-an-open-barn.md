---
status: accepted
date: 2026-12-29
topic: 3D view
---
# An open barn is dark because its floor is painted dark

**Context.** Turid's barn has a doorway an ox walks in at. Seen from the game's camera an empty room behind it showed the yard's grass and full daylight, and the barn read as a gateway.

**Decision.** A hollow building with a look and a thick arcade gets a floor inside: nearly black, and going over into earth in each doorway (`world/building/dress.ts` `within`). The sun's own shadow does the rest.

**Rejected.**
- A black plane in the doorway: the ox would vanish into it at a hard edge instead of lying half in the dark.
- A darker light inside: one more light or shader for a room nobody but the ox goes into.

**Consequences.** Buildings without a look, and open sheds on thin posts, are as they were. The barn's floor cells are walkable, so wizards can go in; the roof doesn't open for them.
