---
status: accepted
date: 2026-12-26
topic: 3D view
---
# The flames read their noise from a texture

**Context.** With the empty steps skipped ([fire skips empty gas](2026-12-26-fire-skips-empty-gas.md)) the laptop still lost about 24 s to freezes on the walk by the burning Water well, down from about 40. What was left of the flames' cost was mostly noise: each sample of `vnoise3` works out 14 hashes, and one step through the gas takes several samples.

**Decision.** The flames on the ground (`fx/fire-floor.ts`) and on bodies (`fx/body-burn.ts`) use `NOISE_TEX` in place of `NOISE` (`fx/glsl.ts`). It has the same functions, but reads the random numbers from a 64-cell cube (`fx/noise-tex.ts`, 256 KB) and lets the graphics card blend them: one read a sample. The cube holds what the hash gives those cells, so the noise has the same character. The flames' shapes at a given moment differ.

**Rejected.**
- The same for every effect: the others take few samples a pixel, and each would need the uniform. Move one over when it shows up in a timing.
- A smaller cube: it repeats every 64 cells, about 30 u of ground at the flames' scale, which is wider than a fire. At 32 a wide fire would show the repeat.
