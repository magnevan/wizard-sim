---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The sergeant's moves are led by her maul, and the arms are solved to it

**Context.** The drill's rule is read off the maul: it hangs overhead, falls, and its head lies on the ground while a Heavy counts. The first idea, a Meshy clip with a maul fixed to one hand, swings empty hands: the head ended anywhere, and the other hand floated beside the haft.

**Decision.** `tools/sprites-3d/sergeant_moves.py` says where the maul is through each move (the right hand's grip and the way the haft points, keyed in time) and which stretch of which clip the body plays. Both arms are then solved to the haft frame by frame, and written out as ordinary clips. Her fists are closed in the mesh itself, since Meshy's rig has no finger bones. The game plays them by the bout's own phase and clock (`view3d/bout.ts` `boutBodyFx`), not by the shared attack table, so the picture can't drift from the rule. The maul stays an ordinary prop on the right hand.

**Why.** The head lands in the gold ring by construction, and a change to a phase's length is a changed key, not a new clip. It cost 6 credits a move for the body and no new code in the game's character drawing.

**Rejected.**
- Two-handed clips from Meshy's library: none holds overhead, and none rests the head on the ground.
- Solving the arms in the game: every frame's cost, for a path that never changes.
- Meshy's better motion model, `prime`: its clips may not be shown in the EU, the UK or South Korea, and our page is public. `tools/meshy/meshy.py motion` always asks for `swift`.
- The brass drum, chains and arms as one Meshy model: the arms turn, droop and fold, and a pair's chains pay out one by one. Only the drum and the straw goblin are models; the rest is built in `view3d/drum.ts`.

**Consequences.** Another two-handed weapon on a Meshy body can use the same solver with its own `MOVES`. If `BOUT`'s timings change by much, check the clip times in `boutBodyFx`.
