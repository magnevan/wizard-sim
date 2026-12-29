---
status: accepted
date: 2026-12-29
topic: Content pipeline
---
# The oath's king and his captain are posed by script, and their cloaks have bones of their own

**Context.** The king who fights at the oath's yard and Yrsa, who keeps him in, needed bodies with moves timed to the sim's blows (`game/packages/sim/src/oath-sword.ts`), a horn that goes from the belt to the mouth, and long cloaks. Meshy's rig hangs a cloak on the legs, so it splits with every step.

**Decision.**
- `tools/sprites-3d/oath_rig.py` poses a body by where its fists, feet, hips and blade are, and `oath_moves.py` holds the keys. Only the legs of the walk and the run are Meshy's. A blow's key lies on the second the fight has it land.
- Each cloak gets six bones, two strings of three, moved by a small cloth simulation when the file is made. The game plays them like any other bone.
- A face that joins cloak and body becomes two, one for each side, so neither tears nor leaves a hole.
- What they hold is a node of its own on a bone, as the goblins' gear is ([why](2026-12-26-goblins-exported-as-made.md)).
- The king's sword is built from its picture: Meshy's came out with a torn grip and point. Yrsa's shield got a bar behind it for the fist, which its picture doesn't show.

**Why.** The library's clips are timed to nothing in the fight and hold no horn, shield or two-edged sword, and each costs credits. Keys can be moved by a tenth of a second in a text file.

**Rejected.**
- A cloak that moves live in the game: more code and time in each frame, for something 90 pixels tall.
- Cutting the faces between cloak and body: it left a slit under Yrsa's left arm.
- His second blow with the same edge as the first: his wrist had to roll half a turn in a tenth of a second, and it snapped.

**Consequences.** If a blow's time changes in the sim, its key here and its row in `export-made.mjs` have to change too. The cloak doesn't know what the game does to a body between clips, so where one clip fades into the next it only blends.
