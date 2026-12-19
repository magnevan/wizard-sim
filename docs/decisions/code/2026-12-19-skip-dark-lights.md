---
status: accepted
date: 2026-12-19
topic: 3D view
---
# A point light that is off is passed over, and one out of reach is not shaded

**Context.** The spell lights are a fixed pool of eight point lights at intensity 0 until a spell asks for one, because a light that appears or goes makes three recompile every lit material, a stall in the middle of a fight. But three works out every light in its loop in full, highlights and all, on every lit pixel of the world, whether or not it gives any light.

**Decision.** `lab/dark-lights.ts` changes three's `lights_fragment_begin`: a light whose colour is zero is passed over, and one out of reach (three already works out `directLight.visible`) is not shaded (its distance is still worked out). The plants' cards, lit in their vertex stage, pass over dark lights the same way. Both add exactly zero, so the picture stays the same, and the pool keeps its size, so nothing recompiles.

If an update of three changes the loop, the shader is left as three has it, and `dark-lights.test.ts` fails.

**Numbers.** Old and new in turn in one page with no spell on (Radeon 780M laptop, 1920x1200), GPU time a frame: A-03 19.9 to 17.6 ms (saves 1.6 ± 0.9 over 16 pairs), S-06 21.8 to 20.0 ms (2.2 ± 1.4). Old and new pictures differ in at most 6 of 2.3 million pixels, by 1 level of 255, with no light on, one near, one far and all eight.

**Rejected.** Hiding the unused lights: the number of lights is compiled into every lit material.
