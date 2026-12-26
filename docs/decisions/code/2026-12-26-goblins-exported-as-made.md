---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# The goblins with jobs go into the game straight from their finished files

**Context.** `export.sh` puts a body through Blender: weapons hang from a bone and stay still in the hand. Five of the eight goblins with jobs have gear that moves by itself (a drummer's sticks, a horn that goes to the mouth, a crossbow that is wound, loaded and shot, a rider with his own bones and bow), as nodes with their own keys.

**Decision.** `tools/sprites-3d/export-made.mjs` reads the finished `.glb` and writes the same two files `export.sh` does. It thins each body to 7,000 triangles over its own corners (meshoptimizer, already in the game), shrinks the pictures, keeps the moves their jobs in a fight need, under the game's names, and sets the blow's times by hand, since the moves were made to those times.

**Why.** Blender's round trip would bake the gear's keys to the bones or drop them, and re-key the bodies. The rest of the game can't tell the difference: `model-pose.ts` plays whatever nodes a move names.

**Rejected.** Turning each piece of gear into bones first: more work per goblin, for the same picture. 5,000 triangles as the others have: the wheel, the hive and the bow go angular close up.

**Good to know.** A corner's bones count as a colour does when the body is thinned; without that a sleeve and the skirt beside it share a triangle that stretches when the arm lifts. The finished files are outside git, in the project's shared files under `new-places/2026-12-26-goblins-with-jobs/moving/finished/`.
