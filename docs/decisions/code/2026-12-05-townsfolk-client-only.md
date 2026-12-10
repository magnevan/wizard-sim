---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Scenery people are drawn by the client, not the sim

**Context.** The infirmary's people (two wounded soldiers on the cots, nurses, a road guard, the groundskeeper; Meshy models through `tools/sprites-3d/`) had to be seen in the scene so the user could judge them there. The sim has only two kinds of body, players and enemies (`TEAM`), and every body in it is gameplay state: it hashes, rolls back and can be hit, healed and pushed. For now these people do nothing but stand, kneel, weed and lie in their beds.

**Decision.** `client/src/view3d/townsfolk.ts` places them per room from a table. Each stands, sits or lies relative to a named piece of the compiled kit scene (its `src`, such as `cot-w1-2` or `road-lamp-4`), in that piece's frame, and loops one clip of its live model on the page's clock from its own start time. The sim never sees them, so the golden hash and the netcode are unchanged, and every peer shows the same thing because the clock drives it. Tune › URL options › Townsfolk (`?folk=0`) leaves them out. Their models are ordinary live models (`export.sh`). Their `roles.py` entries list their clips as `loops`, with no attacks and no death, and `export_game.py` now treats the death clip as optional.

**Rejected.** A sim body kind for them now: it would change the golden hash and every room's bot runs, all for characters that have no rules yet. Healing a wounded soldier (the design's next step) will need sim state, and the sim should get it then, holding just what healing needs (whose bed, how hurt, healed or not), with the client still drawing them. Placing them by fixed scene coordinates: a moved cot or tent would leave its patient lying on the grass. Placing them by markers in the scene file: the cots already name themselves, and a marker per person would double the bookkeeping.
