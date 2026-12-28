---
status: accepted
date: 2026-12-28
topic: World, map and story
---
# Rivers and lakes can be waded and frozen

**Decision.** On the generated lands water is ground you can walk into. It is shallow at its edge and chest deep in the middle: the deeper, the slower you go, down to about half pace, and you are soaked at once and stay soaked while you're in it. Nobody drowns and nobody is stopped. Enemies follow you in, as slow and as wet as you; one with a bridge near takes the bridge.

Cold cast over water, alone or in any mix without Fire, lays ice that everybody walks on, dry and at full pace, wizards and goblins alike. It cracks for its last seconds, and then whoever is on it is in the water. More Cold lasts longer, Fire opens it. Somebody frozen solid in the water freezes a small floe round them.

A waterfall can be climbed, at a crawl through the white water at its foot. Near the map's edge the water carries you no further out. Numbers: `WADE` in `game/packages/sim/src/config.ts`.

**A river runs.** It pushes a wader along, the more the deeper they stand, never at more than 0.6 of a body's own wading pace, chill counted in, so anyone can walk against it. It leaves a wizard who is down where they fell, so a friend can reach them, unless they lie on a piece of ice. Its ice holds to the banks while plates crack loose at the downstream edge, mid-river first, float off and melt. Whoever stands on one rides it, dry, until it melts, goes under a bridge or breaks at a fall. Ice laid in mid-river that touches no bank floats off whole, 0.8 s after the last Cold on it. With two runes of Cold in a plain current the first piece goes after about 2.5 s; ice by the banks can last its full time. More Cold holds longer. A lake hardly runs, so its ice lies still, touching a bank or not. Magne tried three rules on [a page](https://claude.ai/artifact/2mJJy2BPrBB6B95BqjdkVK), and of this one, his own idea, said: "Feels right".

**Why.** Magne, 2026-12-28: "And I think you can’t walk into rivers? They should be walkable but make you wet. And it would be fun in all lakes were freezable. Rivers too. But I’m not sure how to handle to coursing water". On river ice, after the first version of the page: "Hold to the banks looks better, but it feels wrong still, maybe ice should break off the front middle and float down before disappearing?"

**What it costs.** A river no longer cuts the land in two, so a chase doesn't end at the bank; the crossing costs time and leaves you wet for Lightning and Cold instead. No story place can be waded round, since none lies behind water. The one fight that leaned on water is the [bridge with both ends taken](2026-12-27-a-bridge-with-both-ends-taken.md): its rails still hold your feet, but a Blink over them now lands you in the river, soaked and slow, with the goblins wading in after you.

**Rejected.**
- Deep water that stops you: an invisible wall again, a few steps further out.
- Drowning: a death without an enemy, in a game about fights.
- Falls one can only go down: many rivers have no other way out below one, so it trapped people.
- Ice that never holds in a current, or that is as firm as a lake's: tried on the page.

**Not changed.** Survive's river, the opening and the court: their fights are built round water that stops feet.

**Record.** How it's built: [code/2026-12-28-water-depth-from-the-room](../code/2026-12-28-water-depth-from-the-room.md), [code/2026-12-28-one-current](../code/2026-12-28-one-current.md). Replaces the last sentence of [lakes and rivers have banks](2026-12-27-rivers-have-banks-and-a-current.md).
