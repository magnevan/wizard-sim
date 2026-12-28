---
status: accepted
date: 2026-12-28
topic: World, map and story
---
# Rivers and lakes can be waded and frozen

**Decision.** On the generated lands water is ground you can walk into. It is shallow at its edge and chest deep in the middle: the deeper, the slower you go, down to about half pace, and you are soaked at once and stay soaked while you're in it. Nobody drowns and nobody is stopped. Enemies follow you in, as slow and as wet as you; one with a bridge near takes the bridge.

Any Cold you cast over water lays ice that everybody walks on, dry and at full pace, wizards and goblins alike. It cracks for its last seconds, and then whoever is on it is in the water. More Cold lasts longer, Fire opens it. Somebody frozen solid in the water freezes a small floe round them.

A waterfall can be climbed, at a crawl through the white water at its foot. Near the map's edge the water carries you no further out. Numbers: `WADE` in `game/packages/sim/src/config.ts`.

**A river's ice breaks up.** For now it lies as still as a lake's. Next, a river gets its current: it pushes a wader along, and its ice holds to the banks while plates crack off the downstream edge, mid-river first, float away and melt, with whoever stands on them. Magne tried three rules on [a page](https://claude.ai/artifact/2mJJy2BPrBB6B95BqjdkVK), and of that one, his own idea, said: "Feels right".

**Why.** Magne, 2026-12-28: "And I think you can’t walk into rivers? They should be walkable but make you wet. And it would be fun in all lakes were freezable. Rivers too. But I’m not sure how to handle to coursing water". On river ice, after the first version of the page: "Hold to the banks looks better, but it feels wrong still, maybe ice should break off the front middle and float down before disappearing?"

**What it costs.** A river no longer cuts the land in two, so a chase doesn't end at the bank; the crossing costs time and leaves you wet for Lightning and Cold instead. Nothing a story place needs can be walked round this way: no land keeps a stop behind water, and water inside a stop's circle is as closed as before.

**Rejected.**
- Deep water that stops you: an invisible wall again, a few steps further out.
- Drowning: a death without an enemy, in a game about fights.
- Falls one can only go down: many rivers have no other way out below one, so it trapped people.
- Ice that never holds in a current, or that is as firm as a lake's: tried on the page.

**Not changed.** Survive's river, the opening and the court: their fights are built round water that stops feet.

**Record.** How it's built: [code/2026-12-28-water-depth-from-the-room](../code/2026-12-28-water-depth-from-the-room.md). Replaces the last sentence of [lakes and rivers have banks](2026-12-27-rivers-have-banks-and-a-current.md).
