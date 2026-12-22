---
date: 2026-12-21
status: accepted
topic: 3D view
---
# An enemy that has lost you in steam wears a "?"

**Choice.** `lostInSteam` (`sim/src/enemies.ts`) says whether steam has cost an enemy its target: it is making for the spot where it last saw someone, or has nobody to go for while a wizard is up and hidden from it. The HUD's marks (`view3d/hud-marks.ts`) put a bobbing "?" over it, in the pixel style of the health bars and damage numbers.

**Why.** Steam's cover was invisible: goblins stood still and nothing said why. The mark reads at the game camera, where a change of pose would not.

**Asked, not stored.** The answer is worked out from the world each frame, so it needs no new state to roll back or hash. The view asks `steamAbout` first, so a fight without steam pays only that one pass. An enemy held by an order or by the mode's spot isn't looking for anyone, so it gets no mark.

**Rejected.** A new effect in the world, such as a curl of steam shaped as a question mark: the game already has a way to put a fact over a head.
