---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Whoever leads keeps your pace, and running legs cover the ground they show

**Context.** Two of Magne's playtest pins. "these NPCS keep running faster than me, then stopping and looking back. Can we make them just match my pace?" (#705), and "run animations for the npcs look wrong, like they're moving much faster than they're actually stepping on the ground" (#703).

**Decision: the pace** (`sim/src/guide.ts` `LEAD`).
- A leader aims to be `ahead` u past the hindmost wizard along the route. Their speed is the hindmost's own pace along the route, a little faster or slower while they are short of or past that distance.
- With friends strung out in front of the hindmost they keep `before` u past the first of them, up to `atMost`, so nobody runs on a leader's heels.
- They set off as you do and slow to a stop over about half a second as you do, so tapping along doesn't start and stop them. They turn round to look back only after `look` s of standing, so a short stop doesn't spin them.
- They go on without you only to get `ahead` of you in the first place, to the end of the way, and through thorns that have just been cut.
- The pace is measured from how far along the route the wizard got, not from the body's velocity: a wizard who walks into a wall has no pace.

**Decision: the legs** (`tools/sprites-3d/strides.py`).
- A clip's stride is the planted foot's speed times the loop's length, measured from the exported model. `export_game.py` calls it, and run alone it redoes every body in seconds without Blender.
- The old measure added up what the feet did on the ground. In a run both feet are in the air for more than half of the loop, and that part was missing, so every running clip played nearly twice too fast (young guard: 1.79 model units a loop, really 3.42). Walks were 3 to 7 % off.
- `art/live-pose.ts` now counts a model unit at the size bodies are drawn at in 3D. It still had the pixel game's wider one.

**Why.** The two distances of [guides commit to a move](2026-12-22-guides-commit-to-a-move.md) cured the flicker by making the stops long, and the stops are what Magne saw. Matching the pace needs neither.

**Rejected.** Only lowering the guides' speed to a wizard's: they never get ahead, and lose anybody who is hasted. Fixing the legs for people only: the goblins' and the wizards' clips had the same error.

**Consequences.** Goblins and wizards also take fewer, longer steps when they run. A few people have no running clip of their own and use their walk (the teacher, the old soldier, the one with a sling), so they would still shuffle if they ever ran.
