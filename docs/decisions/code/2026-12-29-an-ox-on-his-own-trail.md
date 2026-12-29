---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# The ox walks with his chest, and the rest of him follows its trail

**Context.** An ox, 4 u from chest to hind part, follows a bell along a road 11 to 14 u wide, round bends and through a gap of 6.6 u, and must never be stuck ([the story's largest risk](../design/2026-12-29-lead-the-ox-by-his-bell.md)). The other bodies in the sim are circles that find their way over a grid for bodies of their size (`nav.ts`), up to a brute's.

**Decision.** `sim/src/ox.ts` keeps him apart from the enemies.
- **One circle walks: his chest** (2 u). It finds its way over a patch of 77 x 77 cells of 1 u about itself, for a body that wide, five times a second.
- **The rest is drawn along the chest's own trail**, 2 and 4 u behind. A place his chest has stood is a place all of him fits, so his hind part needs no check of its own.
- **Where he can't turn, he backs out along the trail.** He looks for room to come about before he begins, and a turn begun is ended. He comes about in a wide curve only when the place he makes for lies outside that curve; inside it he turns tighter, or he would walk round it for good.
- **Whoever is shut in between him and a wall, he backs off from** after half a second, as from the bell at his head. Without it he stood at a bend with the wizard he followed wedged behind his shoulder, and neither moved again.
- **He is not in the push between bodies** (`mode.passes`). He moves others aside after everybody has walked, to the nearest spot that isn't rock. Who has no such spot stays, and he passes over them.
- **What spells meet** is three allied bodies laid along him, whole again each tick. `shrugs` on their archetype makes a hit count for nothing but the shake of his head.
- **The same trail is the furrow** (512 marks, 0.5 u apart, each with its tick), so the ferns need no state of their own.

**Why.** Everything lies in two small arrays the rollback copies. The costly part, the look for a way, has a fixed size however large the map.

**Rejected.**
- A stiff body with a real length: it needs a search over direction as well as place, and a bend it can enter but not leave is exactly how he would get stuck.
- A brute with a bigger circle: 8 u of ox in one circle fits no road, and a smaller one lets people stand in his hind part.
- The bell's own trail as his way: he would walk every circle a wizard walked.

**Consequences.** Where he turned on the spot his trail has a corner sharper than his back bends, and [his body](2026-12-29-the-ox-gets-his-body.md) cuts it. Cells of 1 u mean a gap needs about 5 u to be sure of him. The furrow forgets its oldest part after about 256 u.
