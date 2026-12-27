---
status: accepted
date: 2026-12-26
topic: 3D view
---
# Generated land's low steps are grassy banks, drawn only

**Context.** The roads through the wilds stand on level shelves 1.5 m apart ([the trip](../design/2026-12-25-a-trip-through-generated-land.md)). The compiler lays cliff rock only on drops of 2 m and more, so each low step showed the slab's bare side: a dark, dead straight strip, with an even fringe of grass along its brim.

**Decision.** In a scene whose road is a country one (`grCountry`), every open edge of a meadow that drops 0.3 to 2 m to another meadow is covered by a bank of the same grass (`kit-meadow-bank.ts`): steep at the brim, running out at its foot, its reach wandering. The generator (`trip-scene.mjs`) bends the step as it leaves a ramp, so none runs ruler-straight across the view. The fringe on it is thinned to a tuft here and there.

**Why.** The edge is still where the sim stops bodies. The bank's cut is therefore steep in its first half unit, so a wizard who stands against it is covered to the shins and no further. It takes the meadow's own material and nearly upright normals, so grass runs over it without a change of colour.

**Rejected.** Rolling ground: the sim's floors are level, and spells and aiming on a slope are untested. `kit-bank.ts`'s earthen banks: they are for a lawn over water, where nobody stands at the foot.

**Changed on 2026-12-27.** The grass picture stretched down the whole step read as a smear, so the middle of the step is bare earth now and grass only hangs over the brim and climbs the foot: [where the way ends](2026-12-27-where-the-way-ends.md).
