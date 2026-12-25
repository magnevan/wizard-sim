---
status: accepted
date: 2026-12-25
topic: Sim and determinism
---
# A piece of generated land becomes a room by way of a kit scene

**Context.** The land generator (`tools/wilds/land/`, plain seeded JavaScript) makes rolling ground about a kilometre wide. The game walks on flat terraces joined by ramps. This trial asks whether one goblin camp from a generated land can be a real fight.

**Decision.** `tools/wilds/camp-scene.mjs <seed>` cuts out the ground round a camp and its woodcutters and writes an ordinary kit scene, which `compile.py --room` turns into a room. Heights are rounded to shelves 1.5 m apart, the camp on one and the road on the next, with two ways between them, each with a straight ramp. The sim side (`game/packages/sim/src/wilds.ts`) only reads markers, so any land's camp works with the same rules. Things the land's own page never showed had to be added:
- No tree stands within 16 u south of ground you fight on, since it would hide the fight from the game's camera.
- The camp and its tracks are trodden earth; on grass it read as a lawn. A ramp can be `bare`, without the academy's railings.
- Goblins at work notice a wizard at 8 u, and the generator prefers road that runs across the screen for its fights: walking up the screen you see only about 13 u ahead, so at 11 u they noticed you less than a second after you saw them.

**Why.** Everything after the scene (walls, falls, nav, drawing, checks) is what every room already uses, so nothing new can go out of step between players. Writing the scene and compiling it takes a few seconds.

**Rejected.**
- Walking on the rolling ground itself: aiming, spells and nav all assume a flat floor, and nobody has judged how a spell should cross a slope.
- Making the room inside the running game: the compiler is Python. It would have to be ported before land can be made as you play.

**Consequences.** Only one camp of one land (seed 36) has been built and looked at. Other seeds may need more care where the river or the road cuts close. The campfire (`view3d/campfire.ts`) is the kit's own logs with the burning yard's flames and smoke.
