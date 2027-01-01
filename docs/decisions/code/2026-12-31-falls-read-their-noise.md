---
status: accepted
date: 2026-12-31
topic: 3D view
---
# A waterfall reads its noise from a table, and its splash works each corner out once

**Context.** Magne's frames fell from about 60 to 45 a second by a waterfall on a wide land (landb1755313, at 213.5, 49.8), where the splash is painted up to 9.5 times over. A pixel of the curtain asks for 23 value noises, each of four hashes; hashed noise was also what made the [fire effects](2026-12-26-flame-noise-from-a-texture.md) dear on the same graphics card. The splash's balls were 320 loose triangles each, so their two 3D noises ran 960 times a ball for 162 corners.

**Decision.**
- `fNoise` in `kit-fall.ts` reads the four corners of a cell from one texel of a 256 x 256 table and blends them in the shader. The table holds the library's own `hash12`, so the noise has the same character; it repeats after 256 cells. The blend isn't left to the texture unit, whose blending has too few steps between two texels and would show as stairs in the ropes' bump.
- The curtain, the wash and the mist use it. The splash's balls share their corners, which changes nothing in the picture.
- The mist's cards have eight sides instead of four: the round puff is the same, without 17% of the card, all of it outside the puff.

**Consequences.** The streaks and foam fall in other places than before, in the same look. `pixel-cost.mjs layers` times the curtain, puffs, spray, mist and wash apart, and stands at Magne's spot as `slow-falls`.

**Measured** on the laptop's Radeon 780M, with the cheaper ground of the same PR, over two runs: 3.6 ± 0.6 and 3.0 ± 0.4 ms saved of about 20 at Magne's spot, 2.1 ± 0.4 and 1.3 ± 0.2 of about 15 by great falls. At his spot all the falls went from 3.9 to 2.0 ms, and the curtain from 2.1 to about 0.7.
