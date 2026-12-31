---
status: accepted
date: 2026-12-31
topic: 3D view
---
# Grassy banks are baked like the ground they join, and a meadow's pixel does less work

**Context.** Magne's profile on the large generated lands: 16 ms of GPU time in the colour pass, 9 ms on the processor. A view there draws only about 100,000 triangles, so the cost is pixels, and most of the screen is meadow. Colouring in what the [ground cache](2026-12-03-ground-cache.md) leaves to the floors' full shader showed 0.5 to 9% of the screen still running it:
- The low banks' turf (`kit-meadow-bank.ts`) wears the meadow's material but was never split or baked, so all of it ran the whole lawn shader.
- The window baked round the camera stopped a tile short of the view's far edge.
- The rest is the grass parting round the wizards' feet, which has to be live.

**Decision.**
- The banks' turf goes through `splitBaked` as the floors do, and the window reaches 29 u north instead of 25. At the usual camera that fits its 13 rows; pulled out past about 1.13 it doesn't, and then the far rows are left out, not the near ones, which fill the most pixels.
- The lawn's sun shadow (`grShadow`) looks at eight of its 16 lookups first and stops where those agree, with zero gradients so that Direct3D skips the rest ([why that matters](2026-12-22-smooth-soft-shadow.md)). The eight are the subset that misses the least by exhaustive search: at most 2 of the 16 for a straight edge or a round shadow, 3 for a bar. The outer eight miss no edge at all, but a round shadow or fleck of sun half a metre across could hide in the other eight whole.
- `clN`, the noise behind clouds and leaf shade, hashes its four corners together, sharing their first products. The numbers are the same.
- The world position under the clouds' shade comes from the camera's position and the view's rotation, not from `inverse(viewMatrix)` on every pixel, and a cloud's darkening is one `exp2` in place of `pow`.

**Measured.** The share of the screen on the full shader, at three spots of `trip3`: 1.8 to 0.6%, 8.9 to 2.1%, 4.4 to 0.5%. In stills at a held clock the open meadow, the camp road and the wood's edge are the same (at most 7 levels of 255 apart). The banks lose a dark strip along their brim: it was the seam between live and baked grass, and isn't there with the cache off either. On the laptop's Radeon 780M at 1920x1200, four runs that each loaded both builds once, of frames of 10 to 18 ms: 1.2 ms saved on average by the banks (1.0 to 1.4 in every run), 1.3 at the wood's edge (0.4 to 2.5), 0.7 at the stones (0.1 to 1.1), and 0.5, 0.2 and 0.0 in the meadow, by the camp and under the trees, where the runs disagree about the sign. The last two runs had [the pass with no effects](2026-12-31-no-effects-no-pass.md) left out too. Runs differ by more than their own error, so `builds` now loads the pages several times.

**Consequences.** A new piece that wears a floor's material has to go through `splitBaked`, or it runs the whole ground shader. `scripts/pixel-cost.mjs` splits a pixel's cost by part and times two builds against each other.
