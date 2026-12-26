---
status: accepted
date: 2026-12-26
topic: 3D view
---
# Fire's gas stops working where there can be no flame

**Context.** With the shader freezes gone ([one light pool](2026-12-26-one-light-pool.md)), the laptop still froze for about a second every second or two by the burning Water well, for as long as the ring of fire burned. Chrome's timeline showed no thread busy or waiting for that long, and at a quarter of the pixels the freezes were gone. So the graphics card was behind, and the page was held while it caught up. In the cloud's software drawing the flames on the ground (`fx/fire-floor.ts`) cost most of all effects there, and the flames on bodies (`fx/body-burn.ts`) came next. Both walk each pixel's ray through a box, 24 and 18 steps, and worked out all of the gas's noise at every step. The box round a ring is mostly the empty middle.

**Decision.** The shaders leave a step as soon as its answer is known:
- no cell burns at that point (the char map says 0), so there is no noise to read;
- a shooting tongue is too far off, or the point too high, to light anything there;
- nothing is in its ignition's flash (`uFlare`, from the youngest cell), so the five reads that look for it are skipped;
- the finer octaves of the noise can't lift the gas over the point where it shows (`fbm3Over` in `fx/glsl.ts`);
- on bodies, a point outside the sheath of flame reads no tongue noise.

**Measured** in the cloud, software drawing at 960x600, the old and the new shader swapped in one held frame at three places round the well: flames on the ground 1024 to 444 ms, 793 to 340, 517 to 221; flames on bodies 399 to 265, 338 to 238, 194 to 140. The pictures differ in at most 294 of 2.3 million values, by at most 3 of 255.

**Rejected.**
- Fewer steps, or the fire at half the size: cheaper still, but it changes the look.

**Consequences.** The limits in `lickBase` follow from the tongue's own numbers (its height, lean, wiggle and width) and from how far the noise reaches. Change those and the limits must follow, or tongues get cut off straight. The same goes for the noise's strength: `-0.85` and `1.7` in `gas`, and `2.0` in `fx/body-burn.ts`, must match it, or thin flame is lost.
