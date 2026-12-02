# Fire beam carrying a lesser Lightning: the Codex judge rounds (2026-12-02)

The beam `arcane,fire,fire,lightning` (and `arcane,fire,lightning` for the even split), drawn by `game/packages/client/src/view3d/fx/beam-mix.ts` on the kept Fire beam; [thread](../../threads/spell-effects-3d.md), rounds `combo-7` to `combo-9` on the review page.

**The user's words.** On combo-7 (an accent of faint filaments, and a blend with a lightning rail in the core): "neither of these quite hit the spot. I'd say that the accent version is too faint, but the blend doesn't feel like the right way of mixing"; asked for directions, "I think arcs traveling along the flame, maybe arcing to the floor and air sounds good". On combo-8 (the live wire): "It's better, though it needs more polish for sure. I think conceptually the balance between elements in the spell should feel like it roughly matches the rune, though in a 50/50 split it's ok that one side dominates a bit."

**Concept.** `docs/reference/spell-concepts/beams/beam-fire-lightning-2.jpg` (prompt `tools/concept-gen/prompts/2026-12-02-beam-pairs/beam-fire-lightning-2.txt`): three polished takes at two to one, and one take at four to one, two to one and even. Its bolts are long, branching and bow out from the flame; strike points on the floor; a violet glow round the jet at the even split.

**The judge.** A fresh Codex call each time, absolute grades (terrible / weak / ok / good), four items: (a) the balance matches the runes, (b) Fire reads first, (c) Lightning reads as travelling along the flame, (d) it reads at the game camera. Inputs: the concept, the plain Fire beam, and eight frames 1/30 s apart at view 14 for two to one and for even. From round 2 on the target is undying (`undying=1`), so the fire keeps its body; round 1's frames came after the goblin died, when even the plain Fire beam is thin.

| Round | Build | 2:1 | 1:1 | Biggest problem (verbatim) |
|---|---|---|---|---|
| 1 | hops on the jet's surface scaled by share, a violet glow round the jet | weak, all fail | weak, all fail | "Both builds have lost the substantial, shaped flame body that should carry the Lightning." The glow and hop haze: "a continuous parallel luminous rail" |
| 2 | glow removed, sparser crawls, wider bolts | weak (b pass) | weak (b pass) | "Lightning lacks a substantial, independent silhouette outside the fire"; the bolts "an attached lower rail rather than distinct strikes" |
| 3 | short crawls anywhere along the jet, joints well outside the flame, a crown at the hit, haze per strike | weak (b, c, d pass narrowly) | weak (b, c, d pass narrowly) | "Lightning lacks a sufficiently large, branching silhouette outside the flame" (the same problem twice: the stall rule, so the structure changed) |
| 4 | **arches**: runs of three bolts bowing out above or below the flame and landing back on it, forks off the crown, leaps to the floor; runs by Lightning's runes over Fire's | weak (b, c, d pass) | **ok** (b, c, d pass; a fails) | "Lightning lacks enough sustained visual presence across the beam to communicate either rune balance." Changes: more bolts at once, sharply kinked paths instead of "broad polygonal loops", stronger cores |

Then one tuning pass for round 4's three changes (more runs, kinkier paths, brighter cores), shown to the user as `combo-9` without another judge call. Item (a) failed in every round: the judge wants more Lightning than any build gave it; the user decides the balance on `combo-9-balance`.
