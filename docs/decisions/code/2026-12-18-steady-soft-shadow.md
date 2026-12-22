---
status: accepted
date: 2026-12-18
topic: 3D view
---
# The soft shadow's edge samples at fixed angles where it decides, rotated only where it averages

**Context.** Lit faces and paving beside a far-cast shadow showed a dotted hatching (#269), plainest under a lamp's head. The soft shadow (kit-ground.ts clShadow) turned every tap by interleaved gradient noise per pixel, which needs a temporal resolve this renderer doesn't have. Two of its tests were decisions, not averages: the three-tap early-out (plainly lit or shaded) and the two-tap test for how high the caster stands, which set the filter's radius. Per pixel they flipped, so neighbours took a sharp or a wide filter at random, and a thin caster's shadow came out as dots.

**Decision.** The early-out takes four taps and the caster-height test four, both at fixed angles, so they agree between neighbours. Only the averaging filter keeps the rotation, with twice the taps (16, 12 or 8 by the map's size).

**Why.** The grain left is the average's own noise, about a third as strong. The extra taps run only on edge pixels, which are a small share of the screen.

**Rejected.** A fixed pattern for the average too: at the 0.7 u radius it draws a thin caster's shadow as separate ghost copies.

**Later.** Superseded for the average by [fixed angles and a blended tight and wide shadow](2026-12-22-smooth-soft-shadow.md).
