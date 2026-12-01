# Codex on the Steam beam (Arcane + Fire + Water), 2026-12-01

The user: "can you use codex to iterate with the agents until its presentable to me?" Round `combo-3`, the beams. Each round rendered the same evidence (`fx-sheet`, recipe `arcane,arcane,fire,water/force`: t = 0.05, 0.2, 0.6, 1.2, 1.7 at the close camera, view 9, and the game camera, view 14) and sent it to a Codex critic (`gpt-6.1-terra`, text only) with the concept sheet `docs/reference/spell-concepts/beams/beam-steam-1.jpg`, the user's notes on the Fire beam, and Steam's card. From round 4 an enlarged crop of one frame went with it. A fresh Codex (`gpt-6.2-astra`, no history) judged the round-0 build against the current one as shuffled A/B sheets.

Round 0, the first pass: a ray-marched volume in a box round the beam (`fx/beam-steam.ts`, `VOL_FRAG`): a tube of noise-carved density, clear for the first stride at the staff (the kettle's spout), swelling and rising toward the hit, lit by a shadow sample above; a column at the hit; a puff at the launch; the line strip keeps only the spout's thin hot thread; scald puffs and rising wisps as particles; a damp floor strip.

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 1 | Narrow it, let shaded rolls show through: opacity 18 to 7, a dimmer palette, a smaller launch and hit, fewer scald puffs | All, at half strength | The full-strength trial turned it into a dull grey smoke tube; kept a middle ground (opacity 15, cream 1.06, radius 0.30) |
| 2 | Make the silhouette roll and rise: uneven sine swells on the radius and centre line; a longer clear spout; a broader, lower hit | All (spout a little shorter than asked) | Kept |
| 3 | Gradient-normal lighting (6 extra density samples), slow folds, 32 steps, opacity 11 | Folds; a one-sample directional derivative instead of the full gradient (cost); then my own change: the light moved to high and beyond the beam, away from the camera, which is what finally put grey on the visible sides of the rolls | Kept |
| 4 | Lower opacity (12), stronger facing and shadow; a later spout onset; a compact hit lower on the body, scald puffs all round it | All, opacity 14 | Kept |
| 5 | Open a gap where the jet strikes and favour the flanks; narrower beam, finer cross-section; peach heat into the first billows; a smaller launch | All but the smaller launch (it had shrunk every round; the user wants a launch with a moment) | Kept |
| 6 | Thicken the new peeling rolls; a thinner shell wrapping further round the hit; a launch stretched along its travel | The values, not the code form: the critic's `max(..., 0) * mask` form lets the noise fill the whole box again (round 0's first bug) | Kept |
| after | (the last judge: "Its folds stretch sideways along the beam") | Noise made round along the beam (x scale 1.1 to 1.6, flow 2.6 to 3.6) | Kept; not judged |

Between rounds 5 and 6 I added, unprompted by the critic, the judge's ask: buoyant columns peeling up off the beam's top (cells carried with the flow, each leaning back as it climbs, taller the further out).

**Blind verdicts** (Codex `gpt-6.2-astra`, no history, A/B by coin):

| Pair | Picked | Presentable? | Its biggest problem |
|---|---|---|---|
| A = r2, B = r0 | A (current) | No | "the interior reads as one pale strip. The concept shows warm-lit rolls turning over grey undersides" |
| A = r0, B = r4 | B (current) | No | "The steam bunches up in front of the goblin. It needs to split around the torso and curl upward off the shoulders" |
| A = r6, B = r0 | A (current) | No | "the held beam still reads as a flat band. It needs a visible roll that swells around the straight beam and peels upward" |
| A = r0, B = r8 | B (current) | No | "Its folds stretch sideways along the beam, so it still reads as a rippled strip. The kettle concept needs rounded rolls that swell above the straight core and curl upward" |

So the judge preferred the current build every time and never said yes; the loop stopped at its six-round limit. Each objection was fixed in the next round and the next one was narrower: pale strip, then the hit, then the roll, then the folds' direction.

**Where I disagreed with the critic.** Round 1's opacity and palette cut (a grey smoke tube); round 3's six-sample gradient (too costly for this machine's GPU, and a one-sample slope did the job once the light moved); round 5's ever-smaller launch; round 6's code form (it reopened the fill-the-box bug).

**Lessons.** In a volume seen from above, light from above lights every visible surface the same: the shading only reads when the light comes from beyond the subject, away from the camera. Shapes added to a density field must go negative outside their mask, or the noise fills the bounding box.

## The prompts

The critic prompt (round 1; later rounds added a PREVIOUS ROUNDS paragraph summing up what changed and the judge's last objection):

```
Do not generate images. Do not edit files. Answer in text only.

THE SPELL. Wizard Sim is a co-op top-down wizard game (3D, pale sandstone floor). This is Arcane's beam carrying Fire and Water: a held, straight beam from the wizard's staff to whatever it hits (here a goblin), that scalds (Steam). The rule for combined spells (the user's decision): the second element dominates the look. Arcane gives only the shape (a straight held line from staff to hit, its timing, travelling pulses); the look is Steam's. The beam runs about 1.5 s here, then is released and lingers.

THE IMAGES.
1. Close sheet (camera "view 9", closer than the game's): five moments of one cast: t=0.05 the launch, 0.2 and 0.6 running, 1.2 the hit held, 1.7 after release.
2. Game-camera sheet (view 14, how players see it): the same five moments.
3. The concept sheet (six ideas; the chosen one is idea 2, top middle, "the kettle beam": a straight beam of dense warm-white steam rolling and swelling as it goes, a peach heat in its core, with idea 1's clear stretch at the staff, like a kettle spout: nearly invisible right at the hands, then billowing).
Ignore the orange flame on the goblin: that's the game's own Burning status, not part of this effect.

THE USER'S NOTES (verbatim, given on the Fire version of this beam, and they apply here too): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture. Maybe try shaderskills?" Earlier: "both the initial launch and hit look very uninspired. The flame ray looks too 2d and it's a bit too wide". So: no flat stretched band (it must read as a 3D volume), no strings of little sprites, the staff end must look good while it runs, the launch and the hit must be inspired (the hit answers what was hit: spreads over the body, never a stamp), widths near the thin Arcane beam's. Colours on pale sandstone: values far above 1 wash to white; keep real alpha and dark detail so it reads on the pale floor.

STEAM'S CARD (docs/systems/spell-look.md):
- Palette: warm white lit (cream, pale peach), cool grey in its rolls, a peach heat only where it's born; never blue.
- Material: billowing vapour with grey shading so it reads as a body rather than a flat white fog; a few scalding droplets; thin rising curls.
- Motion: buoyant. It rises where Cold's mist sinks: puffs swell and climb faster the longer they live.
- Residue: wisps rising and drifting for a couple of seconds after it ends; damp, darkened stone drying from its edge, no sheen.
- On bodies: curls of steam rising off anyone the steam hit.
It must never read as frost mist or as Water.

THE CODE. game/packages/client/src/view3d/fx/beam-steam.ts (you may read it, and beam-core.ts beside it for the contract). The body is a ray-marched volume (VOL_FRAG, the dens() function) in a box round the beam; the line strip draws only the spout's thin hot core; particles add the scald puffs at the hit and rising wisps; a GroundStrip darkens the floor.

THE ASK. Name the three changes that would most improve it, ranked, each as an exact code change in game/packages/client/src/view3d/fx/beam-steam.ts (what to change, to what values) and what it fixes in the image. Don't score it.
```

The judge prompt (the same each time):

```
Do not generate images. Do not edit files. Answer in text only.

THE SPELL. Wizard Sim is a co-op top-down wizard game (3D, pale sandstone floor). This is Arcane's beam carrying Fire and Water: a held, straight beam from the wizard's staff to whatever it hits (here a goblin), that scalds (Steam). The rule for combined spells: the second element dominates the look. Arcane gives only the shape (a straight held line from staff to hit, its timing, travelling pulses); the look is Steam's. The beam runs about 1.5 s here, then is released and lingers.

STEAM'S CARD: warm white lit (cream, pale peach), cool grey in its rolls, a peach heat only where it's born, never blue; billowing vapour with grey shading so it reads as a body, not a flat white fog; buoyant (it rises; never frost mist, never Water); wisps rising after it ends; damp darkened stone; curls of steam rising off whoever it hit.

THE ART DIRECTOR'S NOTES (given on the Fire version of this beam; they apply here too): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." And: "both the initial launch and hit look very uninspired. The flame ray looks too 2d and it's a bit too wide". So: it must read as a 3D volume, not a flat stretched band; no strings of little sprites; the staff end must look good while it runs; the launch and the hit must be inspired (the hit spreads over the body, never a stamp); not too wide.

THE IMAGES. Ignore the orange flame on the goblin (the game's own Burning status, not part of the effect).
1. A, close camera: five moments of one cast (t=0.05 launch, 0.2 and 0.6 running, 1.2 hit held, 1.7 after release).
2. A, game camera: the same five moments as players see them.
3. B, close camera: the same.
4. B, game camera: the same.
5. The concept sheet: the chosen idea is the top middle one ("the kettle beam": a straight beam of dense warm-white steam rolling and swelling as it goes, a peach heat in its core), with the top-left idea's clear stretch at the staff (nearly invisible at the hands, then billowing).

THE ASK. Which is better, A or B, and why (two lines)? Then: is the better one presentable to the game's art director as a first pass, judged against the concept and the notes: yes or no, and if no, the single biggest problem.
```

## The answers

### Critic, round 1

The biggest improvement would come from making the steam narrower and more translucent, then giving the two ends distinct shapes. These are starting values to tune in motion; I haven’t rendered them.

1. **Narrow the volume and let its shaded rolls show through.** In `dens()`, replace the radius and vertical shaping with:

   ```glsl
   float R = (0.055 + 0.20 * sqrt(clamp(x / 4.0, 0.0, 1.0))
              + 0.015 * uN * t01) * (1.0 + 0.65 * gAf);
   float yc = 0.16 * t01 * t01 + rise;
   float dy = q.y - yc;
   float ry = dy > 0.0 ? dy / (1.0 + 0.65 * t01 + 0.5 * gAf) : dy * 1.2;
   ```

   In the march, change the opacity coefficient from `18.0` to `7.0`, and replace the palette with:

   ```glsl
   vec3 cream = vec3(0.94, 0.88, 0.78);
   vec3 grey  = vec3(0.34, 0.33, 0.32);
   vec3 peach = vec3(0.98, 0.65, 0.46);
   ```

   Also change the peach mix to:

   ```glsl
   c = mix(c, peach, clamp(heat * (0.55 + 0.25 * pulse), 0.0, 0.65));
   ```

   This addresses the broad, nearly opaque white cloud in both camera views. The lower optical density exposes overlapping shaded rolls, while the reduced radius brings the beam closer to the thin Arcane silhouette. Restricting pulse colour by `heat` keeps peach near the spout rather than colouring the whole beam.

2. **Make the clear spout and launch one continuous, directional form.** In `dens()`, change the spout to:

   ```glsl
   float spout = smoothstep(0.3, 1.35, x);
   ```

   Replace the launch block, from `float la` through `float launch`, with:

   ```glsl
   float la = uAge;
   float travel = clamp(la / 0.32, 0.0, 1.0);
   vec3 lc = vec3(0.55 + 1.15 * travel, 0.04 + 0.12 * travel, 0.0);
   float lm = (1.0 - smoothstep(0.18, 0.48, la)) * step(0.0, la);
   float launch = (1.0 - length((q - lc) * vec3(0.65, 1.4, 1.4))
                   / (0.10 + 0.18 * travel)) - (1.0 - lm) * 1.6;
   ```

   In `LINE`, use a subtler premultiplied core:

   ```glsl
   float sp = smoothstep(0.0, 0.12, along)
            * exp(-max(along, 0.0) * 1.8)
            * step(along, len + 0.1);
   float w = 0.018 + 0.008 * max(along, 0.0);
   float core = exp(-(across * across) / (w * w)) * sp * uOnL;
   float a = core * 0.38;
   return vec4(vec3(0.98, 0.72, 0.53) * a, a);
   ```

   The current launch expands into a large ball, and the running cloud starts abruptly near the staff. This creates a brief advancing puff that grows out of a clear stretch, with a restrained hot thread visible at the spout during the hold.

3. **Replace the wide hit column with a smaller body-hugging cloud, and reduce the separate puff layer.** Replace the hit block from `vec3 h` through `float plume` with:

   ```glsl
   vec3 h = q - vec3(L + 0.02, -0.22 + rise, 0.0);
   float hy = max(h.y, 0.0);
   float pr = 0.25 + 0.16 * hy;
   float pm = smoothstep(-0.45, 0.05, h.y)
            * (1.0 - smoothstep(0.65, 1.55, h.y))
            * uHit;
   float plume = (1.0 - length(vec2(h.x * 1.15, h.z)) / pr)
               - (1.0 - pm) * 1.6;
   ```

   In `STEAM_RATE`, change `scald` to `(n: number) => 6 + 2 * n`; in `SCALD`, change the size line to:

   ```glsl
   p.size = (0.14 + 0.08 * rnd(k, 24.0))
          * (0.6 + 1.5 * (1.0 - pow(1.0 - age, 1.6)));
   ```

   This should stop the held hit from becoming the largest white mass in the shot. The volume remains centred around the struck body, while fewer, smaller rising puffs suggest scalding steam coming off it instead of a stack of visible sprites. The existing scene-depth clipping still governs which portions are visible around the goblin.

### Critic, round 2

The biggest improvement would be to make the steam’s **silhouette roll and rise** while preserving its current brightness. The sheets already show a continuous vapour body, but at game scale it reads as a fairly uniform white tube. These are the three changes I’d try, in order, in `beam-steam.ts`.

1. **Give the volume larger, uneven rolling swells.** In `dens()`, replace the `R` and `yc` assignments with:

   ```glsl
   float swell = 1.0
     + 0.16 * sin(x * 2.4 - uClock * 3.2)
     + 0.09 * sin(x * 4.1 - uClock * 4.6 + 1.3);
   float R = (0.06 + 0.3 * sqrt(clamp(x / 4.0, 0.0, 1.0))
     + 0.02 * uN * t01) * swell * (1.0 + 0.8 * gAf);
   float yc = 0.22 * t01 * t01 + rise
     + 0.10 * t01 * sin(x * 1.7 - uClock * 2.4);
   ```

   This changes the volume itself, not its colour or overall opacity: the envelope will swell and climb asymmetrically as it travels. It should break up the straight-edged, stretched appearance in the running frames while keeping the existing narrow average width. The two frequencies are deliberately different so the swells do not form a regular chain of puffs.

2. **Make the clear spout and launch develop together.** In `dens()`, change the spout and launch definitions to:

   ```glsl
   float spout = smoothstep(0.55, 1.65, x);
   ```

   ```glsl
   float la = uAge, lp = sqrt(clamp(la / 0.4, 0.0, 1.0));
   vec3 lc = vec3(0.75 + 1.1 * lp, 0.04 + 0.15 * lp, 0.0);
   float lm = (1.0 - smoothstep(0.12, 0.4, la)) * step(0.0, la);
   float launch = (1.0 - length((q - lc) * vec3(0.8, 1.15, 1.15))
     / (0.08 + 0.26 * lp)) - (1.0 - lm) * 1.6;
   ```

   This leaves more breathing room around the staff during the held cast and puts the initial swelling farther down the emerging beam. It addresses the abrupt white plug at the staff end without adding a separate sprite or widening the effect.

3. **Spread the impact steam around the target before it rises.** Replace the hit plume in `dens()` with:

   ```glsl
   vec3 h = q - vec3(L + 0.03, -0.28 + rise, 0.0);
   float hy = max(h.y, 0.0);
   float pr = 0.38 + 0.24 * hy;
   float pm = smoothstep(-0.45, 0.05, h.y)
     * (1.0 - smoothstep(0.55, 1.55, h.y)) * uHit;
   float plume = (1.0 - length(vec2(h.x * 0.85, h.z)) / pr)
     - (1.0 - pm) * 1.6;
   ```

   The broader base and slower widening put more vapour around the impact and less emphasis on a narrow column above it. The existing scald particles then carry the effect outward and upward. This is still an approximation around the hit point: the shader has no target-body geometry, so it cannot literally conform steam to the goblin.

These are proposed values, not visually tested changes. I’d evaluate them at both camera distances, especially the first frame and the held impact, before adjusting brightness or adding more particles.

### Critic, round 3

The main problem is in the volume shader: the outline has shape, but the high extinction makes the first pale layer dominate the ray, while the current lighting gives the rolls too little directional contrast. I’d make these three changes in `beam-steam.ts`, in this order.

1. **Light the actual roll surfaces.** In `VOL_FRAG`, replace the `over` and `lit` calculation and the following `mix` with a density-gradient normal. Also change the `cream` and `grey` definitions above the loop:

   ```glsl
   vec3 cream = vec3(0.98, 0.91, 0.80);
   vec3 grey = vec3(0.42, 0.41, 0.40);
   vec3 peach = vec3(1.15, 0.7, 0.46);
   ```

   ```glsl
   vec3 ld = normalize(vec3(-0.3, 0.8, 0.52));
   float e = 0.10;
   vec3 grad = vec3(
     dens(q - vec3(e, 0.0, 0.0), hh) - dens(q + vec3(e, 0.0, 0.0), hh),
     dens(q - vec3(0.0, e, 0.0), hh) - dens(q + vec3(0.0, e, 0.0), hh),
     dens(q - vec3(0.0, 0.0, e), hh) - dens(q + vec3(0.0, 0.0, e), hh)
   );
   vec3 normal = grad / max(length(grad), 0.001);
   float facing = max(dot(normal, ld), 0.0);
   float over = dens(q + ld * 0.18, hh);
   float lit = clamp(0.30 + 0.70 * facing - 0.18 * over, 0.0, 1.0);
   vec3 c = mix(grey, cream, lit);
   ```

   This should give individual lobes cream-lit tops and flanks with grey undersides, instead of treating much of the interior as the same pale strip. The grey is neutral rather than blue; peach remains concentrated by the existing heat calculation. This is the most expensive change: it adds density evaluations inside the march.

2. **Carve broader internal folds into the density, without changing the beam’s width.** In `dens()`, replace the current `float n` and `float d` lines with:

   ```glsl
   float n = fbm3(p);
   float folds = vnoise3(p * 0.72 + vec3(8.3, 2.1, 5.7));
   float d = base * 1.2 + (n - 0.5) * 2.8
           + (folds - 0.5) * 0.75 - 0.08 - 0.35 * gAf;
   ```

   The additional, slower-moving 3D variation creates broad density pockets for the new lighting to reveal. It uses the existing rotating, advected coordinates, so the detail turns with the vapour rather than forming a row of sprites or a stretched texture.

3. **Let the march see slightly farther into the dense steam, with enough samples to resolve those folds.** Change:

   ```ts
   const VOL_STEPS = 32;
   ```

   and, inside the march, change the extinction from `15.0` to `11.0`:

   ```glsl
   float a = 1.0 - exp(-d * 11.0 * dt);
   ```

   This retains substantial coverage while reducing the tendency for the first surface to become an opaque pale sheet. The extra steps help keep the smaller density and lighting changes stable at game-camera scale. Together with the gradient lighting, this will cost more GPU time, so it should be checked with several simultaneous beams.

These are proposed starting values, not visually tested results; the game-camera view is the decisive check for whether the grey folds remain visible without turning the beam into smoke.

### Critic, round 4

The depth problem is **improved but not yet fixed**. The close crop has grey lobes and an irregular edge, but the center still merges into a pale horizontal mass; at game distance it reads mostly as one white strip. The concept’s rolls have clearer light-and-shadow separation and climb off the beam.

My three changes, in order, are all in `beam-steam.ts`:

1. **Make the volume’s folds visible before the ray saturates.** In `VOL_FRAG`, change the absorption coefficient from `19.0` to `12.0`, and replace the lighting calculation with:

   ```glsl
   float facing = clamp((d - dl) * 13.0, -1.0, 1.0) * 0.5 + 0.5;
   float lit = clamp(0.18 + 0.92 * facing - 0.55 * over, 0.0, 1.0);
   ```

   Keep the existing cream and grey colors. The current high absorption makes the nearest pale surface dominate quickly; this gives the grey pockets more room to show without darkening the entire palette. The stronger local shadow should distinguish individual rolls at game distance. This is the first change I would render and tune, because its apparent strength depends on the ray path.

2. **Give the steady spout a more deliberate transition and integrate the launch.** In `dens()`, change the spout and launch center to:

   ```glsl
   float spout = smoothstep(0.5, 1.65, x);
   vec3 lc = vec3(0.55 + 0.8 * lp, 0.02 + 0.18 * lp, 0.0);
   ```

   Change the launch radius expression from `(0.08 + 0.3 * lp)` to `(0.06 + 0.22 * lp)`. In `LINE`, change the core’s decay from `1.3` to `1.0`.

   The current launch reads as a separate cloud already well away from the wizard, while the running beam starts as a pale wedge. A slightly longer visible thread and later volume onset make the staff end read as a clear kettle spout; the smaller launch puff grows into that transition.

3. **Make the hit wrap and rise around the body.** In `dens()`, replace the plume setup with:

   ```glsl
   vec3 h = q - vec3(L + 0.03, -0.38 + rise, 0.0);
   float hy = max(h.y, 0.0), pr = 0.32 + 0.20 * hy;
   float pm = smoothstep(-0.3, 0.0, h.y)
            * (1.0 - smoothstep(0.45, 1.35, h.y)) * uHit;
   ```

   In `SCALD`, change the angular spread multiplier from `2.4` to `3.14159265`, and change the vertical starting range from `(rnd(k, 23.0) - 0.6) * 0.6` to `(rnd(k, 23.0) - 0.5) * 1.0`.

   This keeps the impact column compact, starts it lower on the target, and distributes scald puffs around the full body and over more of its height. In the current sheet, the beam largely ends as a white mass across the goblin; this should make the hit read more as steam climbing off it.

These are proposed starting values, not verified renders. No files were edited.

### Critic, round 5

The held hit is **not yet clearly fixed**. The crop shows steam reaching the goblin, but its dominant shape still reads as a white mass in front of the torso, with a large pale puff below it. I can’t confidently see the jet split around the body and rise from the shoulders. The following are the three changes I’d try first in `beam-steam.ts`, ranked. These values are proposed starting points; they have not been rendered or tested.

1. **Open the impact around the body and reduce the foreground puffs.** In `dens()`, replace the hit shell block from `vec3 h` through `float plume` with:

   ```glsl
   vec3 h = q - vec3(L + 0.32, -0.3 + rise, 0.0);
   float hy = max(h.y, 0.0);
   float rr = length(h.xz);
   float shellR = 0.44 + 0.16 * hy;
   float shellW = 0.09 + 0.04 * hy;
   float flanks = smoothstep(0.10, 0.34, abs(h.z));
   float heightMask = smoothstep(-0.45, -0.10, h.y)
                    * (1.0 - smoothstep(0.75, 1.55, h.y));
   float front = 1.0 - smoothstep(-0.05, 0.55, h.x + 0.15 * hy);
   float pm = heightMask * front * flanks * uHit;
   float plume = (1.0 - abs(rr - shellR) / shellW) * 0.9
               - (1.0 - pm) * 1.6;
   ```

   In `SCALD`, change the base radius from `0.2 + out1` to `0.38 + out1`, reduce the size expression to `(0.11 + 0.06 * rnd(k, 24.0)) * (0.6 + 1.3 * (1.0 - pow(1.0 - age, 1.6)))`, and change `scald: (n: number) => 9 + 2 * n` to `scald: (n: number) => 5 + n`.

   This gives the hit a gap in its front-facing center, favors the flanks, and leaves room to see the torso. Smaller, fewer sprite puffs should stop the large lower white blob from hiding that shape. The exact wrap will still depend on the target’s collision point and camera angle.

2. **Make the running beam narrower and give its rolls more internal structure.** In `dens()`, change the radius line and the noise coordinate line to:

   ```glsl
   float R = (0.05 + 0.23 * sqrt(clamp(x / 4.0, 0.0, 1.0))
              + 0.015 * uN * t01) * swell * (1.0 + 0.8 * gAf);
   ```

   ```glsl
   vec3 p = vec3(x * 1.1 - uClock * 2.6,
                 yz.x * 1.8 - uClock * 0.7,
                 yz.y * 1.8) * 1.45;
   ```

   In the lighting loop, change `float dl = dens(q + ld * 0.09, hh)` to `float dl = dens(q + ld * 0.14, hh)`.

   The game-camera sheet currently reads as a fairly uniform white ribbon, despite the volume underneath. A smaller envelope and finer cross-sectional variation should expose more individual shaded folds while keeping the warm lit portions; the wider lighting sample should make those folds easier to distinguish without darkening the whole palette or reducing global opacity.

3. **Carry the warm spout into the first billows and shape the launch around it.** Replace the `heat` assignment in `dens()` with:

   ```glsl
   heat = clamp(exp(-max(x - 0.65, 0.0) * 1.15) * 0.9
                + 0.3 * max(launch, 0.0), 0.0, 1.0)
        * clamp(1.0 - r, 0.0, 1.0);
   ```

   Change the launch center and radius to:

   ```glsl
   vec3 lc = vec3(0.45 + 1.0 * lp, 0.02 + 0.14 * lp, 0.0);
   ```

   ```glsl
   float launch = (1.0 - length((q - lc) * vec3(0.7, 1.25, 1.25))
                   / (0.05 + 0.18 * lp)) - (1.0 - lm) * 1.6;
   ```

   Finally, in the volume color mix, change `+ 0.12 * pulse` to `+ 0.06 * pulse`. The current heat decays before much of the volume appears, leaving the staff end as a thin pale line followed by a white cloud. This keeps the clear stretch, places peach inside the first steam, and gives launch a smaller, forward-moving swell instead of a round puff. The reduced pulse tint keeps the warmth concentrated near its birth.

### Critic, round 6

The roll is **not fully fixed**. The crop shows some uneven upper lobes, but at game scale the held spell still reads mostly as a horizontal white band, with the strongest distinct shape concentrated at the hit. These are the three changes I’d make, in order, in `beam-steam.ts`.

1. **Give the rising rolls enough continuous density to survive the noise.** In `dens()`, replace the column mask and its contribution to `beam` with:

   ```glsl
   float pmk = smoothstep(-0.15, 0.05, topY)
             * (1.0 - smoothstep(H * 0.65, H, topY))
             * step(0.3, ph) * bm;
   float roll = max(1.0 - pd / rc, 0.0) * pmk;
   beam = max(beam, roll * 0.85);
   ```

   Then change `rc` from `0.1 + 0.12 * yr + 0.04 * ph2` to `0.15 + 0.15 * yr + 0.04 * ph2`.

   The existing subtraction suppresses the column wherever its mask is fractional, and the subsequent noise can erase much of what remains. This makes the attached rolls more visible as they climb, without widening the underlying beam or darkening the whole palette. It is the change most likely to address the judge’s flat-band concern.

2. **Make the hit wrap around the goblin instead of collecting into one white patch.** In the hit plume, change:

   ```glsl
   float shellR = 0.44 + 0.16 * hy, shellW = 0.11 + 0.06 * hy;
   float flanks = mix(0.15, 1.0, smoothstep(0.05, 0.28, abs(h.z)));
   float front = 1.0 - smoothstep(0.15, 0.85, h.x + 0.10 * hy);
   float pm = smoothstep(-0.5, -0.12, h.y)
            * (1.0 - smoothstep(0.9, 1.8, h.y))
            * front * flanks * uHit;
   float plume = max(1.0 - abs(rr - shellR) / shellW, 0.0) * pm * 0.8;
   ```

   This keeps the shell thin, strengthens the gap at the center, lets it reach farther around the flanks, and carries it higher. The intended result is steam splitting around the body and rising off it, rather than the rounded white stamp visible in the crop.

3. **Make the launch emerge from the clear spout as a swelling roll.** Replace the launch center and shape with:

   ```glsl
   vec3 lc = vec3(0.65 + 1.05 * lp, 0.02 + 0.25 * lp, 0.0);
   float lm = (1.0 - smoothstep(0.12, 0.45, la)) * step(0.0, la);
   vec3 lq = q - lc;
   float launch = (1.0 - length(lq * vec3(0.65, 1.0, 1.15))
                         / (0.05 + 0.22 * lp))
                - (1.0 - lm) * 1.6;
   ```

   This moves the early puff farther down the clear stretch and stretches it along the direction of travel while it rises. At `t=0.05`, it should read more like the first billow forming from a kettle spout, while preserving the thin staff end during the held cast.

These are targeted shader recommendations based on the supplied frames and code; they haven’t been rendered or tested.

### Judge (r2)

**A.** Its narrow, nearly clear stretch at the staff makes the first billow feel pressurized.  
At game distance, A keeps a straight path to the goblin, while B’s broader plume hides the contact point.

**Presentable as a first pass? No.** The biggest gap is the volume of the held beam. Its outline billows, but the interior reads as one pale strip. The concept shows warm-lit rolls turning over grey undersides, and that depth needs to read at game distance.

### Judge (r4)

**B is better.** The nearly clear stretch at the staff opens into a narrower jet, closer to the concept at game distance.  
Grey undersides give B’s rolls more depth. A fills in early and hides much of the goblin behind a broad white cloud.

**No.** B’s biggest problem is the held hit. The steam bunches up in front of the goblin. It needs to split around the torso and curl upward off the shoulders so you can see where the jet strikes.

### Judge (r6)

A is better. The clear stretch at the staff gives the steam room to swell, and the narrow jet keeps the hit readable at game distance.  
B has more billowing volume, but it fills in right at the staff and hides much of the goblin once the beam lands.

**No.** A’s biggest problem is that the held beam still reads as a flat band. It needs a visible roll that swells around the straight beam and peels upward, so the steam has depth without making the whole cast wider.

### Judge (r8)

**B is better.** The short, nearly clear stretch at the staff makes the narrow jet opening into steam readable at game distance.  
B’s grey folds give the vapour more depth. A has the concept’s density, but its broad white plume hides the goblin at impact.

**No, it isn’t ready for the art director.** The biggest problem is the held beam’s volume. Its folds stretch sideways along the beam, so it still reads as a rippled strip. The kettle concept needs rounded rolls that swell above the straight core and curl upward.
