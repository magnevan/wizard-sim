---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# Library blows are put right by a script, and the check judges a blade by its own plane

**Context.** The motion check called three older characters' blades flat (issue 928) and the big goblin's hammer early and through the ground (issue 929). Two of the three blades were a mistake of the check: it took a blade's widest direction for its edge, which on a hook or a sickle runs along the haft.

**Decision.** `tools/motion-check/measure.mjs` asks how far a blade leaves its own plane as it moves (limit 30°). `tools/sprites-3d/swing_moves.py` remakes the library's Right Hand Sword Slash with a way home before the chest (the cultist, the hooded raider, the old soldier), and Heavy Hammer Swing with a held warning and a fast fall that stops on the ground (the chieftain). The game's own timing of the blows didn't change.

**Why.** The chieftain's shockwave sets off 1.1 s after he starts, and hurts whoever it reaches; the game lines a clip's hit up with the start. So the hit marked in the clip has to be the moment the hammer lands, and the clip has to spend its 1.1 s on a warning you can read.

**Rejected.** Moving only the hit mark: the library's hammer lands 1.6 s in and then goes on into the ground. Buying new clips: the wind-ups are good, and only the ends were wrong. A list of curved blades with their edges by hand: the plane needs no list.
