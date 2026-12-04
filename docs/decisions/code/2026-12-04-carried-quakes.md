---
status: accepted
date: 2026-12-04
topic: 3D view
---
# Earthquakes carrying an element: Earth's heave with the element's own ring riding over it

**Context.** Earth's ring carrying an element (the Fire, Frost, Water, Steam, Arcane and Ice quakes) drew as a stand-in: `earth-ground.ts` claimed only a quake of Earth alone. The direction the user agreed, 2026-12-04, as for the geysers and blasts: Earth's rolling quake stays, and the element bursts up through it as the crest passes.

**Decision.**
- `isEarthQuake` claims every Earth-led quake, so the tiles lift and tip, the cracks open and the dust rolls for all of them.
- Each element's ring predicate (`isFireNova`, `isColdNova`, `isWaterNova`, `isSteamNova`, `isArcaneNova`, `isIceNova`) takes a nova or an Earth-led quake (`ring-shape.ts` `novaOrQuake`) and still checks its own look. A carried quake's burst event therefore plays that element's kept ring, following the caster as rings do, with no code of its own in the renderers. The stand-ins step aside through the same flags.
- The Arcane nova is a short burst gone by 0.6 s, too slight beside the heave, so the Arcane quake also burns Arcane's sigil (`SIGIL_GLSL`) on the tiles the crest lifts, as the Arcane geyser does on its bulge (a quake `Rec` now carries `extra`).
- The rings keep their own timing, not the quake's crest (fronts at about the same speed; checked on sheets at view 10).

**Rejected.** Pushing a still burst at the caster's spot, as the geysers do: a quake travels, and each element's ring already travels and follows its caster. A new per-element "seam" effect (fire licking out of the cracks): more to build and judge for each element, when the kept rings already read as the element bursting out over the heave.
