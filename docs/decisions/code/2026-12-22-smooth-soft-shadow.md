---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The soft shadow filter samples at fixed angles and blends a tight and a wide shadow

**Context.** Magne saw a swirly pattern along shadow edges, plainest in the start court. To stop shadows shimmering, [the filter's angle followed a smooth world noise](2026-12-19-shadow-texel-snap.md). Sixteen lookups give sixteen faint steps across the edge, and a smoothly turning disc bends those steps into whorls. The same edges also had hard-cut patches: the filter's radius jumped in quarters with the caster-height test, and the five-lookup early-out missed edges that crossed the disc between its points.

**Decision.** In `kit-ground.ts` clShadow:
- No rotation at all. The wide disc takes 24 lookups at every shadow setting (it was 16, 12 or 8), from a table worked out once in TypeScript, packed toward the middle, so the steps are small, straight and fade out at the rim.
- The caster's height no longer sets a radius. A tight and a wide shadow are both worked out and blended by the share of nearby casters that stand 4 u or more above, so the softness changes gradually.
- The early-out reads the point and 8 of the disc's own lookups (9, it was 5), and an edge pixel reuses them. The 8 were searched for: a straight edge or a thin bar can slip past them while covering at most 5 of the 24. The wide shadow is eased at both ends, so what slips past is too faint to show as a bright fleck.
- Lookups use `textureGrad` with zero gradients (the map has no mipmaps). ANGLE turns that into Direct3D's `SampleCmpLevelZero`, so the early-out really skips the rest and the loops stay loops.

The lawn's shadow keeps its 16 lookups and its blade-scale wobble, at one fixed angle.

**Rejected.** Noise per pixel or per shadow texel: grain that crawls or twinkles as the view moves, with no temporal pass to hide it. A fixed 16-lookup disc: [ghost copies of thin casters](2026-12-18-steady-soft-shadow.md); at 24 or more, weighted to the middle, each copy is too faint to see in the stills.

`textureLod`: ANGLE turns it into `SampleCmp`, which needs gradients. A vertex shader (the cards') then fails with X4532, and pixel shaders unroll and run everything. On the laptop that build lost the graphics context on load; SwiftShader in the cloud showed nothing wrong.

**Measured.** The first version merged took 32 lookups at 4096, 16 of them before the early-out (17 on a plain pixel, 54 on an edge). On the laptop's GPU it cost 2 to 3.5 ms a frame in the opening, 13 to 24%, so it was cut to this one.

**Trade-off.** More lookups than before the swirls were fixed: 9 on a plainly lit or shaded pixel (it was 5), 39 on an edge pixel (it was 25, 21 or 17).
