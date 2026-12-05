---
status: accepted
date: 2026-12-05
topic: 3D view
---
# A GLSL kit for the effects' ray marches, depth reads and shared ramps

**Context.** The spell effects' shaders repeated the same lines. The read of the opaque scene's depth appeared in about 40 fragment shaders, and the box-slab entry, the camera-forward depth clip and the march jitter in up to 16 ray marches. The axis-box vertex shader was byte-identical in three files, and the gas ramp, cold ramp and fan mask were copied between effects (#77). Every one of those shaders is a kept look, so the kit must not change a pixel.

**Decision.** `fx/glsl.ts` adds:
- `DEPTH`: the stage's depth uniforms, `sceneZ()` (the scene's view depth under the pixel) and `sceneDist(rd)` (its distance along a camera ray). It goes in fragment shaders only, after `#include <packing>`.
- `MARCH`: `boxEntry(ro, rd, lo, hi)` and `marchJitter()`.
- `BOX_VERT`: the axis-box vertex main.
- `FLOOR_GAS_RAMP` (fire-floor, fire-spray-gas, body-burn), `JET_GAS_RAMP` (beam-fire, missile-fire), `COLD_RAMP` (arc-frost-vapour, beam-cold) and `FAN_K` (arcane-nova, life-ground, steam, water).

It was applied by script, conservatively. A template got the kit only where it declared the depth uniforms after `#include <packing>`. A prologue collapsed into `sceneDist` or `boxEntry` only where its temporaries (`fwd`, `scene`, `inv`, `t0`, `t1`, `tn`) were not used again. Elsewhere `float scene = sceneZ();` stays as a line.

**Why.** The functions do the same arithmetic as the lines they replace, and the ramps are the same text. All 72 frames of the effects baseline (every family at three moments, `--gl soft`) were compared before and after.

**Rejected.**
- One parametrised gas ramp, `gasRamp(h, c0..c4)`. Fire-wave's ramp mixes per-colour palettes (`pal()`), and passing five colours changes each shader's code for no gain.
- Merging cold.ts's and ice-spikes.ts's fan masks into `FAN_K`. Their edges are deliberately different (wider and ragged), so merging them would change the look.
- Moving the soft-particle fade (`clamp((scene + vz) / k, 0, 1)`) into the kit. The divisor and what gets faded (alpha, colour or both) differ per effect, and a helper would just hide one line.

**Record.** Issue #77.
