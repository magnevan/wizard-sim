---
status: accepted
date: 2026-12-16
topic: Content pipeline
---
# Greybox lamps ship as the made lamp; a greybox piece left in a room is a warning

**Context.** An audit of the opening's older models (`/mnt/project-files/old-models/audit.md` in the project files) found that the lamps at the start garth (G1, sim (-46, -36) and (-45, -29)) and the battery court (sim (219, -123) and (249, -123)) were `vignette.lamp`: the greybox stand-in, a black stick with a pale box on top. The art target's repaint of G1 shows a lit wrought-iron lantern there. The made street lamp (`dress.lamp`: an iron or stone post with a gilt or caged lantern) already stood elsewhere on the map.

**Decision.** A kit.json piece can name a made piece to ship as: `made: {piece, parts}`. Compile (`compile.py`, where vignettes and set pieces are placed) puts that piece in its place, with those parts unless the scene names its own. `vignette.lamp` ships as `dress.lamp` with the iron post and the gilt lantern (`lamp-post-iron`, `lantern-gold`), the pair closest to the repaint. That applies in every scene, and in any scene made later, with no scene edited. A `vignette.*` piece with no made piece is a compile warning, `greybox`, which the map editor shows with the other findings. Today only `vignette.bench-planter` is left, and only in the lab patches (patch-a, patch-b).

The lamps join the night's lamp bake as every `dress.lamp` does (`view3d/kit-scene.ts` LAMP). In the default morning mood, lamps are off (`lamps: 0`), so they stand unlit, with their lantern's own painted glass.

**Why.** The swap is one rule, at the one place every scene's pieces pass through, so a greybox piece that has a made piece can't reach a shipped room. The warning catches the ones that don't have one yet.

**Rejected.**
- Rewriting the scenes' `vignette.lamp` objects to `dress.lamp`. That fixes four lamps but not the next scene. The map editor's lamp tool would still place the stand-in.
- Drawing a better lamp in the greybox branch of `kit-render.ts`. That would be a second lamp alongside the made one.
- Seeded random parts, as a dress piece laid by rule gets. Two lamps of one gateway could differ, and the stone post doesn't read as the repaint's iron.

**Consequences.** The opening, patch-a and patch-b were recompiled (regenerate, don't hand-merge). `tools/kit/test_greybox.py` checks the swap, the warning, and that every `made` piece exists. The greybox lamp branch in `kit-render.ts` now only draws in a scene that was never compiled.
