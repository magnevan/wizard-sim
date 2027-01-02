---
status: accepted
date: 2027-01-02
topic: 3D view
fights: [rocks]
fights-line: In the wilds you walk under pines and oaks, only their trunks stop you; an old tree's big roots stop you too
---
# A tree blocks as wide as its stem

**Context.** Pines, oaks and blossom trees are grown in code with a bare stem and the crown over one's head, but blocked as wide as the models they replaced: 5, 7 and 6 u. A wizard stopped 2 u from a thin trunk, at nothing. That was every second stop nobody could see beside the roads of the green country. The old wood's big trees had the reverse: their trunk blocked (4.6 and 5.2 u across) and one walked through roots higher than one's waist.

**Decision.** A kit piece may have a `stem` (`tools/kit/kit.json`): how wide it blocks, where that isn't its footprint (`solid` in `tools/kit/room.py`). Pine 1.4 u, oak 2, blossom 1.8; the old trees 7 and 6. An old tree also has `roots`, a wall along each thick one. The footprint still says how much room a tree takes, so nothing moves when a scene is laid again.

**What changes elsewhere.** Only rooms with such a tree on walked ground: the six roads `trip` to `trip6` and the camp `wilds`, exported again. Their fights have more room between the trees, and a trunk covers less against arrows. The opening, Survive, the infirmary and the lake have those trees where nobody walks.

**Rejected.** Smaller footprints: the generator and the scatter space trees by them, so crowns would grow into each other. A wider circle round an old tree in place of its roots: between them one would stop at nothing again.
