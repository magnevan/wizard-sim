---
status: accepted
date: 2026-12-23
topic: Content pipeline
---
# The young guard's way is paved, as its own unlit terrace

**Context.** He turned off the paved north road onto an earth path, and a new player walked on through the arch to the grand stairs, which looked like the way (#604).

**Decision.**
- `greybox.py` paves his way with the road's stone and width (`GUARD_WAY`), swinging east off the north road, south of the graduation court's railing. One road lamp stands at the turn. The stretch on into the arch is narrower.
- It is its own terrace, `t-guard-way`, because the court's place covers most of it and must `keep` it. Keeping `t-road` would also have kept every district road inside the court's large rectangle, over the court's own.
- The terrace is `unlit`: `compile.py` stands no dressing lamp within 10 u of it. Without that the court's dressing lit the new kerbs, including a lamp at the arch mouth, which pointed the wrong way.
- It is `flush`: no kerb runs across its mouth onto the court's road, which lies 0.15 m lower.
- The court's planting keeps off the way by `keep` circles in `planting.py`, since the place's own scene doesn't have it.
- The earth path and `compose.py`'s `lead-paths` are gone.

**Rejected.** A wider or brighter earth path: it still loses to paving.

**Consequences.** The court's lamps along its road moved along by a few u, and two near the junction are gone. `GUARD_WAY`, the world file's `leads.guide` and the planting's `keep` circles have to move together.
