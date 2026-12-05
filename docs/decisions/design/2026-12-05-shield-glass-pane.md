---
status: accepted
date: 2026-12-05
topic: Visuals and deaths
---
# Shield's force field is a pane of glass

**Context.** Phase 3, step 0: what Shield's force field is made of, before barriers, wards and guards are built ([thread](../../threads/spell-effects-3d.md)). Round `shield-1` showed six materials; the first sheet had them edge on, and the user: "the shield material is difficult to judge from the angle you gave". Redrawn face on (`docs/reference/spell-concepts/shield/shield-looks-2.jpg`).

**Decision.** Panel 2, the glass pane: a clear, faintly gold sheet with a crisp bright rim (the user: "2 looks pretty good. I think how it looks in motion will be key though, and that it responds to things like hits well."). So the field is judged in motion first: how it rises, takes hits, weakens and breaks. The bright parts carry it, since gold is faint on the warm paving: a crest, a seam on the floor, the edges.

**After the first clips** (round `shield-2`; the user: "Break looks wrong. Shield doesn't break in sections. The render looks ok otherwise. I think maybe there should be a bit more of a ground effect though. And the barrier is much taller"):
- A barrier has no health of its own; it's tied to its caster's concentration (the user's words). That was always the rule (Shield's Model A); the per-segment HP that let the middle fall while the ends stood was a bug in the old code, now fixed. Every blow drains the Shield pool, the field weakens as the pool falls, and at the reserve the barrier gives way whole: every segment of the cast shatters together.
- It is one surface: a hit's flash, ring and cracks cross the joins between its segments (the user, on the second clips: "the flashes clearly stop at boundaries between segments, that doesn't look right").
- It stands 4.5 u, well over the wizard (the user asked for 4 to 5; it was 2.5).
- More on the ground: the seam is a wide ruled band etched in the floor (a hot core line, a rule each side, glyph dashes, the field's light spilling over the stone) with motes rising off it.

**Allies' spells passing through** (the user asked for it, then for "a cool solution, or keep it simple?"): a friendly pass is quiet and physical, an enemy hit stays loud, because allies shoot through a barrier all the time. A pass draws nothing on the glass. It bends: a shot drags it into a tent that springs back, a held beam dips it like a lens, and what's behind warps through the bend. A drawn iris and a ring round the beam came first; the user found them flat ("a circular image rendered on top of the wall"). The user on the bending version, seen with a beam and an Ice shard stream: "this looks beautiful". The raise (erupts, overshoots, a shock ring over the floor) and the soft wavering crest were kept in the same round ("Clip 2 - this looks good").

**Later.** How hard a blow drains the pool (`STRUCT.absorbPerHp`) waits for the casters' regen to be balanced; the user: a goblin's blow is meant to be small.

**Rejected.** The aurora curtain (my first pick): face on, its gold folds read as flame, too close to a Fire-coated field. The scales: the most shield-like, kept as an idea for how a field could lose plates as it weakens. Threads, runes and bands: busy, or decoration more than a wall.
