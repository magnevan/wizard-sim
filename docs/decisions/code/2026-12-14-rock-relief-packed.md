---
status: accepted
date: 2026-12-14
topic: Content pipeline
---
# The Stone walls' relief is one packed map: height in R, slopes in G and B

**Context.** The cast Stone walls (PR #139, commit `a49c9ee`) are shaded with the painted rock tile projected three ways (triplanar) plus a relief map, `game/content/generated/textures/relief/rock-relief.png`. That map was committed without the script that made it, so it couldn't be rebuilt after the rock tile is repainted ([#140](https://github.com/magnevan/wizard-sim/issues/140)). The kit's other relief maps come from `tools/kit/relief.py` as a pair: a grey `-height.png` and a tangent-space `-normal.png`.

**Decision.** `python tools/kit/relief.py --packed [rock]` writes the map from `textures/rock.png` (`packed()` in `tools/kit/relief.py`). It is one RGB picture at half the paint's size (512 px for the 1024 px tile), read as linear data (no sRGB):
- **R, height:** the paint's luminance (2x2 averaged) less a 15.5 px wrapping blur (the broad light taken out), softened by 0.8 px, divided by its spread, then `0.5075 + 0.4469 tanh(0.4704 z + 0.0638)` so the deepest cracks and brightest knobs don't clip. Mean about 136 of 255.
- **G, B, slopes:** the 8-bit height's central differences toward +u (right) and +v (up the picture; row 0 is v = 1), stored as `128 + 125 (h[+1] - h[-1])`, h in 0..1. 128 is flat.

The shader (`stoneMaterial` in `game/packages/client/src/view3d/fx/standins-batch.ts`) samples it once per projection, takes `channel - 128/255` as the slope along that projection's two axes, blends the three by the face's weights and tilts the face's normal by 7.4 times the slope; R adds a small height term.

**Why.** The shader's own comment gives the main reason: slopes filter well. The mip chain averages slopes, which stays a fair slope, where averaged normals shrink toward flat and distant ridges sparkle. Packing the height beside them makes it one texture fetch per projection instead of two. (The commit that added the map gave no other reason; this record was written afterwards, for #140.)

**Rejected** (alternatives the format rules out, not ones its author recorded).
- The kit's `-height` plus `-normal` pair: two fetches per projection, and normals that don't filter.
- Slopes computed in the shader from neighbouring height texels: more fetches per projection, and the same sparkle at a distance.

**Consequences.** The script's height constants were fitted to the committed map, since its original script was lost. From the committed R channel the G and B rule gives the committed G and B to 99.9% of pixels (the rest are off by 1). From `rock.png` the whole map comes out within about 3 levels in 255 of the committed one (R: RMSE 3.0, 99th percentile 9; G and B: RMSE 1.7), and looks the same side by side, but it is not byte-identical, so the committed map was kept. Run the script after repainting `rock.png`, then look at a Stone wall (`npm run shot:3d`). Another rock or stone surface that wants this look can take the same format with its own name.

**Record.** [#140](https://github.com/magnevan/wizard-sim/issues/140); the kit's relief maps: [building surfaces](2026-12-07-building-surfaces.md).
