# Codex on the Water spray, 2026-11-29

The user, twice: "It reads a bit as gaseous rather than water", then "It still reads a bit like gas. Can you iterate with codex? Have it give you feedback and make suggestions". Each iteration sent Codex the spray at the game's distance, a close-up, a motion strip, Magicka 2's spray (from the user's clip) and the previous build, with the code, and asked for a score and the three changes that would do the most. Every suggestion was built as written unless noted. Pictures: `2026-11-29-water-spray-loop.jpg` (the builds side by side). The prompts are in the job's scratch folder, not kept; each one is the critique's question plus the code at the time.

| Iteration | Score | What it said, in a line | Built |
|---|---|---|---|
| 0 | 4/10 | The smoke flipbook is the root problem: "opaque, overlapping cauliflower puffs" read as a foamy cloud | A continuous translucent water sheet as the body (`water-sheet.ts`), the puffs as sparse torn foam, crisp droplets |
| 1 | 5/10 | Now a transparent sheet with scattered beads; the reference is a dense, fast-moving mass of broken water | Advected ridges and channels, a rounded front from its real position, fewer beads, more foam; the sheet's head on the foam's curve, no reversed strip on release |
| 2 | 6.5/10 | Reads as flowing water, but the paving shows through and the white contour lines suggest a film | An opaque blue middle with broad white water, irregular ridges, gentler ripples on a 128 x 28 grid, three times the foam on the sheet's surface; the early-release jump fixed |
| 3 | 8/10 | Reads as a forceful stream; the large soft white patches read a little as slush | Smaller white breakup, narrow glints along the flow, droplets along the edges on their own motion (`BEAD_WATER`), a longer rounded front and tail |

## Iteration 0

**4/10 for water readability.** The blue colour and spray silhouette communicate water, but the dominant forms are opaque, overlapping cauliflower puffs, so it reads as a foamy cloud.

Yes—the **smoke flipbook is the root problem**. Sharpening its outline and adding highlights preserves its cloud structure while making it resemble solid foam. The Magicka reference has a comparatively continuous blue interior with small white disturbances; your version is mostly large white disturbances.

I would make these three changes, in this order.

### 1. Replace the main puff volume with a continuous, translucent water sheet

Keep your existing raindrop footprint and propagation timing. Build one subdivided mesh: **64 segments along the stream, 12 across**, with coordinates `s ∈ [0.04, 1]`, `v ∈ [-1, 1]`. A shallow sheet will be visible from this camera angle and gives you connected liquid surfaces instead of disconnected clouds.

Use the inverse of your existing motion to recover normalized travel age:

```glsl
float travelAge(float s) {
  return 1.0 - pow(
    clamp((1.0 - s) / 0.96, 0.0, 1.0),
    1.0 / 1.2
  );
}

float a = travelAge(s);
float travelSeconds = 0.72 * a;
vec4 A = aimAt(uTime - travelSeconds);

float w = fanW(A, s);
vec3 pos = sprayAt(
  A, s, v * uHalf, 0.0,
  axisH(s) - 0.45 * a * a
);
```

This preserves your current reach, width, travel curve and fall. Gate each section using whether the button was held at `uTime - travelSeconds`, so startup and the travelling cutoff remain intact.

Give the sheet shallow, **connected** surface deformation:

```glsl
// Assumes vnoise3 returns 0..1; remap if yours differs.
// Each parcel keeps a phase derived from its emission time.
float emitTime = uTime - travelSeconds;
float n = vnoise3(vec3(
  emitTime * 10.0,
  v * 3.0,
  s * 2.0
));

pos.y += (n - 0.5) * 0.06
       * (1.0 - v * v)
       * smoothstep(0.04, 0.2, s);
```

For the fragment look:

- Base colour: `vec3(0.16, 0.56, 0.68)`.
- Base alpha: **0.32–0.48**, varied slowly by surface thickness.
- Derive a surface normal from the displaced mesh, using fragment derivatives or finite differences. Add **small, directional specular patches**, rather than contour lines on every noise level.
- Keep white highlights below roughly **10% of the visible surface**. Use `pow(max(dot(N, H), 0.0), 64.0)` with your scene light, whitening only where this is strong.
- Output premultiplied colour as you already do.

Remove `LOOK_PUFF_WATER` as the main body. **Do not retain the current smoke layer underneath at its existing coverage.** This sheet is the biggest readability improvement.

### 2. Rebuild the remaining foam as sparse, small breakup at the bulb

Your current water rate is **56–96 puffs/second**, with `cover = ... * 0.88`. A few overlapping particles become nearly opaque. The nominal size multiplier also grows from `0.85` to `1.35`: **about 59% growth**, despite the “barely any swelling” comment.

Use the puff slots for foam fragments instead:

```ts
waterFoamRate = (n: number) => 20 + 4 * n;
waterFoamLife = 0.72;
```

Retain the existing `s` motion and positions, but change:

```glsl
p.size = (0.055 + w * 0.035)
       * mix(1.0, 0.8, age);

p.col = vec4(age, s, 0.0, 1.0);
```

Replace the smoke texture with a **water breakup atlas**: elongated torn patches, thin branching films and separated droplets, with substantial empty space between them. No rounded cloud lobes; no soft shaded volume. Paint the mask independently from any highlights.

Concentrate visibility downstream:

```glsl
float downstream = smoothstep(0.55, 0.78, col.y);
float fade = smoothstep(0.0, 0.05, age)
           * (1.0 - smoothstep(0.6, 1.0, age));

float cover = mask * downstream * fade * 0.65;
vec3 c = vec3(0.85, 0.94, 0.97);
return vec4(c * cover, cover);
```

Align fragments with projected travel direction, allowing only **±15°** random variation. Remove the full random `p.rot`.

Also delete the current `gl` contour-line highlight and bright-rim calculation. Together they outline the smoke’s internal lobes and silhouette, emphasising exactly the structure you want to lose.

### 3. Replace the glowing beads and Fire motion with directional liquid droplets

`LOOK_BEAD` is a Gaussian glow with a bright centre. That reads as sparks or magical mist. Fire’s `EMBER` motion is also unsuitable unless it already gives you forward momentum and downward acceleration; its implementation is missing here.

Make a dedicated droplet layer:

- Rate: **`24 + 6 * n` per second**, replacing the doubled ember rate.
- Lifetime: **0.24 seconds**.
- Spawn along the outer downstream sheet, `s = 0.65–0.95`.
- Initial velocity: **4 m/s forward**, **±0.8 m/s sideways**, **0.4–1.2 m/s upward**.
- Gravity: **9.8 m/s² downward**.
- Diameter: **0.018–0.045 m**.
- Fade during the final **0.06 seconds**.
- Clip fragments outside the existing raindrop footprint if its boundary must remain exact.

Motion should explicitly use seconds:

```glsl
float t = age * 0.24;
p.pos = birthPos + initialVelocity * t
      + vec3(0.0, -4.9 * t * t, 0.0);
```

Render a compact, elongated droplet, aligned to its **screen-projected velocity**. Use a length of `diameter + screenPlaneSpeed * 0.008`, capped at `0.12 m`. Implement that in the quad vertex expansion; the meaning of your existing `p.stretch` is not supplied, so `0.07` cannot be reliably translated into a visible aspect ratio.

Replace the Gaussian with a bounded ellipse:

```glsl
float r = length(uv);
float aa = max(fwidth(r), 0.002);
float mask = 1.0 - smoothstep(1.0 - aa, 1.0, r);

float glint = exp(
  -dot(uv - vec2(-0.25, 0.3),
       uv - vec2(-0.25, 0.3)) * 65.0
);
vec3 c = mix(vec3(0.25, 0.65, 0.75),
             vec3(0.95, 0.99, 1.0), glint);
float alpha = mask * col.w * 0.75;
return vec4(c * alpha, alpha);
```

That produces discrete drops with a small reflected highlight rather than glowing motes.

### What looks broken in the frames

- **The bulb looks like a separate foam mass.** Its large lobes obscure the connection between nozzle and tip, especially close up.
- **The stream visibly slows into a terminal cloud.** Your travel derivative approaches zero at the end, while particles remain large. Preserving that timing is workable, but the tip needs the sparse breakup above to avoid looking like accumulating smoke.
- **The shutdown leaves a detached cloud** around `1.57–1.73 s`. A travelling cutoff is appropriate; the surviving chunk’s cloud texture makes it look like lingering gas.
- **The goblins appear pale or ghosted in the `0.07 s` frame.** That is worth checking separately for a hit/status flash or transparency issue; the images alone cannot establish the cause.
- In the supplied shader, **`uPuffFrom` is declared but unused**. If it is intended to control a layer handover, it currently cannot do so.

## Iteration 1

**5/10.** It now reads as water, but mostly as a transparent sheet with scattered beads; the reference reads as a dense, fast-moving mass of broken water.

My previous advice pushed the continuous surface too far. Keep it as the carrier, but give it much stronger internal breakup and overlapping depth cues. The reference’s brightness comes from many small disturbed surfaces, not a uniformly pale body.

### 1. Replace the smooth glass shading with dense, advected water ridges

This is the biggest change. Your current noise produces broad, low-contrast color variation, while the specular is gated so tightly that most of the surface stays featureless.

Replace the fragment shader’s `f1` through highlight/alpha calculation with the following. Keep the existing `m` calculation and final premultiplied output, using these new `f1` and `f2` values:

```glsl
// Constant emission time follows a parcel of water.
// Higher frequency along travel, broader structures across the stream.
float f1 = vnoise3(vec3(vEmit * 22.0, vV * 3.5, 1.0));
float f2 = vnoise3(vec3(vEmit * 49.0, vV * 8.0, 7.0));
float flow = 0.65 * f1 + 0.35 * f2;

// Broken, curved wave crests, carried with the flow.
float phase = vEmit * 27.0 + vV * 1.3 + 1.7 * f1;
float wave = 0.5 + 0.5 * sin(6.2831853 * phase);
float crest = smoothstep(0.72, 0.96, wave)
            * smoothstep(0.30, 0.65, f2);

float thick = max(0.0, 1.0 - vV * vV);
float body = smoothstep(0.25, 0.75, flow);

vec3 c = mix(
  vec3(0.10, 0.40, 0.53),
  vec3(0.38, 0.75, 0.88),
  body
);
c = mix(c, vec3(0.78, 0.94, 1.02), crest * 0.8);

float alpha = mix(0.30, 0.60, thick)
            * mix(0.75, 1.15, body);
alpha = mix(alpha, 0.78, crest * thick);
```

This deliberately makes **dark translucent channels alternate with denser pale ridges**. Don’t simply raise the whole sheet’s alpha: that would strengthen the ice pane.

Also increase the vertex displacement enough to make those surfaces physically distinct. Replace `n` and `rip` with:

```glsl
float envelope = (1.0 - v * v)
               * smoothstep(0.04, 0.25, s);

float n = vnoise3(vec3(emit * 22.0, v * 3.5, 1.0));
float phase = emit * 27.0 + v * 1.3 + 1.7 * n;
float rip = (
  0.07 * sin(6.2831853 * phase)
  + 0.06 * (n - 0.5)
) * envelope;
```

Leave `bulge`, `axisH`, travel, and lateral placement unchanged. This adds height variation inside the existing footprint.

For this iteration, remove the current specular block entirely. `dFdx(flow)` and `dFdy(flow)` are screen-space derivatives being added to world-space normal components; that makes the result depend on screen orientation and resolution. Establish readable moving ridges first, then add properly transformed bump normals if needed.

### 2. Round and break up the advancing front using its actual location

Your `tip` mask only knows about `vS ≈ 1`. At 0.3 seconds, the mesh ends around `s = 0.417`, so that mask does nothing: you see the final straight row of triangles.

Keep the existing head/tail progression and timing. Add these varyings to both shaders:

```glsl
// VERT: out; FRAG: in
float vFrontGap;
float vBackGap;
```

In the vertex shader, make the existing longitudinal bounds explicit:

```glsl
float lo = 0.04 + tail;
float hi = max(head, 0.05);
float s = mix(lo, hi, position.x);

vFrontGap = hi - s;
vBackGap = s - lo;
```

Round the last section geometrically, **inside** the existing raindrop envelope:

```glsl
// After W is calculated:
float capLength = min(0.09, 0.45 * max(hi - lo, 0.001));
float q = clamp((hi - s) / max(capLength, 0.001), 0.0, 1.0);
float frontRound = sqrt(max(0.0, q * (2.0 - q)));
```

Multiply the lateral argument to `sprayAt` by `frontRound`:

```glsl
v * uHalf * 0.92 * frontRound
```

Then replace the fragment `tip`, `start`, and `m` calculation:

```glsl
float front = smoothstep(
  0.0, 0.018 + 0.025 * f2, vFrontGap
);
float back = smoothstep(0.0, 0.025, vBackGap);
float m = edge * front * back;
```

This keeps the same reach and arrival time, but turns the growing front into a rounded, irregular termination. It also gives the departing tail a fade.

Guard against an exhausted interval **before** constructing the vertices. Once `lo >= hi`, the sheet should be hidden; otherwise the release code eventually creates a reversed strip.

### 3. Replace most of the floating beads with moving, downstream water fragments

The large, horizontally flattened cyan ovals are conspicuous in the close-up. They resemble suspended confetti. Changing their fragment shader cannot fix their motion: they still use Fire’s `EMBER` trajectory.

For now, reduce Water’s bead rate from:

```ts
(n: number) => 2 * RATE.ember(n)
```

to:

```ts
(n: number) => 0.35 * RATE.ember(n)
```

Reduce their Water-specific size to **40% of the current size**, wherever `EMBER` assigns `p.size`. A separate Water motion shader is the eventual fix; the reduction immediately stops them dominating.

Put the particle budget into the existing water fragments. Change Water’s puff rate to:

```ts
(n: number) => 60 + 8 * n
```

In `PUFF_WATER`, replace the size with:

```glsl
p.size = (0.08 + w * 0.045) * mix(1.0, 0.8, age);
```

Keep its travel curve and lifetime. Replace the look’s downstream/fade/color/coverage block with:

```glsl
float downstream = smoothstep(0.35, 0.65, col.y);
float fade = smoothstep(0.0, 0.05, age)
           * (1.0 - smoothstep(0.82, 1.0, age));

vec3 c = mix(
  vec3(0.40, 0.75, 0.88),
  vec3(0.95, 1.08, 1.12),
  smoothstep(0.58, 0.76, n)
);
float cover = mask * downstream * fade * 0.62;
return vec4(c * cover, cover);
```

Currently the foam starts appearing downstream just as its lifetime fade starts suppressing it. These changes give you **more numerous, smaller fragments that remain visible through the bulb**, providing depth above the sheet without rebuilding the cauliflower.

### Anything broken

- **Sheet and foam do not share the same advancing front.** At 0.3 seconds, the sheet reaches about `s = 0.417`; the puff curve reaches about `s = 0.498`. Matching the final 0.72-second arrival does not match their intermediate motion. I have preserved your existing timing in the changes above, but this discrepancy needs an explicit decision.
- **Release can reverse the geometry:** `0.04 + tail` eventually exceeds `hi`.
- **Check the `aimAt` contract.** The sheet passes `ago`; particles pass `uTime - ts`. Those may be intentional, but the supplied code does not establish that they represent the same emission aim.
- The duplicated look-shader tail in the pasted code would be a syntax error if it exists in the source; it looks like a paste artifact.

## Iteration 2

**6.5/10.** It now reads as flowing water, but the visible paving, long white contour lines, and smooth outer skin still suggest a rippling film rather than the reference’s dense, aerated spray.

The improvement from iteration 1 is clear. My previous advice pushed the foam too far toward sparse decoration; the reference needs substantial **internal white water**, even while individual droplets remain small.

### 1. Give the body an opaque blue interior with broad, broken white water

This will make the biggest difference at game distance. Your current opacity usually lets the paving dominate, and the brightest material is concentrated into thin crests. Make the middle substantially denser and put white water into patches with area.

In `FRAG`, replace the block from `float thick` through `alpha = mix(...)` with:

```glsl
float thick = max(0.0, 1.0 - vV * vV);
float body = smoothstep(0.25, 0.75, flow);

// Broad internal aeration, carried outward with the water.
// Preserve a blue throat; develop broken white water downstream.
float churnNoise = vnoise3(vec3(
  vEmit * 36.0,
  vV * 7.0 + 1.2 * f1,
  13.0
));
float churn = smoothstep(0.44, 0.66, churnNoise);
float downstream = smoothstep(0.12, 0.55, vS);
float foam = downstream
  * clamp(0.70 * churn + 0.45 * crest, 0.0, 1.0);

vec3 c = mix(
  vec3(0.18, 0.53, 0.68),
  vec3(0.43, 0.78, 0.89),
  body
);
c = mix(c, vec3(0.88, 0.97, 1.00), foam);

// Dense central water, with translucency retained toward the sides.
// Existing edge/front/back masks still provide the silhouette.
float alpha = mix(0.38, 0.91, smoothstep(0.0, 0.75, thick));
alpha *= mix(0.92, 1.0, body);
alpha = mix(alpha, 0.97, foam * thick);
```

Keep your existing `edge`, `front`, `back`, and premultiplied output. This preserves the footprint and timing. Judge this at game distance: the central paving joints should become difficult to follow, while the outer fringe still transmits the floor.

### 2. Break up the continuous white ribs and reduce the inflated skin

The close-up exposes long, coherent white ribs wrapped over a smooth volume. Those are doing more to suggest a transparent shell than the missing beads are.

Replace the fragment shader’s `phase`, `wave`, and `crest` definitions with:

```glsl
// Irregular narrow ridges, interrupted across their length.
// No periodic sine bands.
float ridgeNoise = vnoise3(vec3(
  vEmit * 43.0 + 1.4 * f1,
  vV * 5.5,
  19.0
));
float ridgeDistance = abs(ridgeNoise - 0.52);
float aa = max(fwidth(ridgeNoise), 0.005);
float crest =
  (1.0 - smoothstep(0.025, 0.070 + aa, ridgeDistance))
  * smoothstep(0.40, 0.65, f2);
```

In `VERT`, reduce the surface displacement:

```glsl
float rip = (
  0.025 * sin(6.2831853 * phase)
  + 0.025 * (n - 0.5)
) * envelope;
```

And use:

```ts
const NU = 128, NV = 28;
```

The stronger opacity from change 1 supplies mass; the surface no longer needs large corrugations to communicate water. The higher grid resolution also reduces the coarse interpolation of the existing vertex waves.

### 3. Make the foam a visible moving breakup layer throughout the bulb

Currently you have small quads, a restrictive procedural mask, delayed appearance, and modest birth rate multiplying together. Too little survives at game distance. Increase the number and coverage of torn fragments without returning to large smoke puffs.

Change the water puff rate to:

```ts
(n: number) => 180 + 24 * n
```

Keep `puffLife: 0.72` and the existing travel curve. In `PUFF_WATER`, replace the position and size assignments with:

```glsl
// Match the sheet's cross-section so fragments sit within/on the body,
// rather than following a lower, separate trajectory.
float crossV = sd * 0.85 * smoothstep(0.0, 0.5, s);
float bulge = sqrt(max(0.0, 1.0 - crossV * crossV))
  * min(0.32, 0.08 + w * 0.35);

p.pos = sprayAt(
  A, s, side, 0.0,
  axisH(s) - age * age * 0.45 + bulge
    + (rnd(k, 74.0) - 0.5) * w * 0.08
);
p.size = (0.10 + w * 0.065) * mix(1.0, 0.85, age);
```

In `LOOK_PUFF_WATER`, change these four assignments:

```glsl
float mask =
  smoothstep(0.44, 0.58, n * (0.55 + 0.6 * oval)) * oval;

float downstream = smoothstep(0.18, 0.48, col.y);

vec3 c = mix(
  vec3(0.65, 0.86, 0.94),
  vec3(0.98, 1.02, 1.04),
  smoothstep(0.48, 0.70, n)
);

float cover = mask * downstream * fade * 0.82;
```

Keep the existing fade. These fragments provide moving white breakup over the denser body; their individual outlines should remain small. Leave the beads alone for this pass—the spray should read correctly without depending on them.

### Anything broken

- **Early release jumps the leading edge forward.** In `VERT`, any finite `uEnd` immediately forces `hi = 1.0`, even if released before the front reaches full range. Replace that line with:

  ```glsl
  float hi = reachAt(uTime / T);
  ```

  Your existing `lo` then follows the last emitted water, while the front continues its original travel.

- **The white ribs visibly resemble a stretched surface texture**, particularly in the close-up. Change 2 addresses this.
- **The small foam fragments follow a lower surface than the sheet**, because they lack its bulge. Change 3 corrects that mismatch.
- The round front is improved. The remaining smooth, bag-like appearance is primarily a material and breakup problem; keep the raindrop geometry and travel timing.

## Iteration 3

**8/10.** It now reads as a forceful stream of water; the remaining ambiguity comes from the large, soft, pale patches, which make the bulb look slightly like wet foam or slush.

The opacity change helped substantially. I would keep the dense blue body and the current shape and timing. The reference’s main remaining advantage is its mixture of a coherent stream, smaller turbulent detail, and loose spray around the perimeter.

1. **Make the white breakup smaller and give the blue more room between patches.**

   The close-up shows large, rounded white islands. Their size and softness now contribute more to the ambiguity than the underlying sheet does. Replace the `churnNoise`, `churn`, and `foam` calculations with:

   ```glsl
   float churnNoise = vnoise3(vec3(
     vEmit * 68.0,
     vV * 13.0 + 0.7 * f1,
     13.0
   ));
   float churn = smoothstep(0.49, 0.65, churnNoise);
   float downstream = smoothstep(0.12, 0.55, vS);
   float foam = downstream
     * clamp(0.62 * churn + 0.30 * crest, 0.0, 1.0);
   ```

   Keep the existing blue colors and alpha calculation. In `LOOK_PUFF_WATER`, reduce the final cover multiplier from `0.82` to `0.55`; keep the increased particle count. This preserves numerous fragments without letting their overlaps obscure the finer body texture.

2. **Add a restrained layer of narrow highlights running along the flow.**

   There is plenty of churning detail now, but comparatively little that says *water moving rapidly away from the hands*. Add this immediately after the sheet’s existing `c = mix(c, ..., foam)`:

   ```glsl
   // Long along travel, narrow across it; both fields advect
   // with the same emission coordinate as the body.
   float filament = vnoise3(vec3(
     vEmit * 12.0,
     vV * 42.0 + 0.65 * f1,
     31.0
   ));
   float interruption = vnoise3(vec3(
     vEmit * 65.0,
     vV * 11.0,
     47.0
   ));
   float streak = smoothstep(0.64, 0.77, filament)
     * smoothstep(0.43, 0.64, interruption);
   streak *= smoothstep(0.06, 0.25, vS)
     * (1.0 - smoothstep(0.78, 1.0, abs(vV)));

   c = mix(c, vec3(0.91, 0.99, 1.0), streak * 0.38);
   ```

   Leave alpha unchanged. These should be short, interrupted glints inside the water, not another network of white contour lines.

3. **Give the perimeter small, water-specific droplets instead of Fire’s ember motion.**

   The bulb still reads as a fairly continuous object. A few clearly separated drops would establish that the boundary is breaking into liquid. Keep `LOOK_BEAD`, but use this motion for Water:

   ```glsl
   const BEAD_WATER = streamMotion(/* glsl */ `${SPRAY_HEAD}
   Particle particle(float k, float age, float ts) {
     vec4 A = aimAt(uTime - ts);
     float s = 0.04 + 0.96
       * (1.0 - pow(1.0 - age, 1.2));

     float signSide = rnd(k, 91.0) < 0.5 ? -1.0 : 1.0;
     float spread = smoothstep(0.0, 0.5, s);
     float crossV = signSide
       * (0.88 + 0.16 * rnd(k, 92.0)) * spread;
     float w = fanW(A, s);
     float bulge = sqrt(max(0.0, 1.0 - crossV * crossV))
       * min(0.32, 0.08 + w * 0.35);

     Particle p = P0();
     p.alive = true;
     p.pos = sprayAt(
       A, s, crossV * uHalf, 0.0,
       axisH(s) - 0.45 * age * age + bulge
         + 0.10 * sin(3.14159265 * age)
     );
     p.size = 0.07 + 0.05 * rnd(k, 93.0);
     p.stretch = 0.02;
     p.rot = 0.0;
     float fade = smoothstep(0.05, 0.18, age)
       * (1.0 - smoothstep(0.78, 1.0, age));
     p.col = vec4(0.0, 0.0, 0.0, fade);
     return p;
   }`);
   ```

   In the Water bead layer, use `BEAD_WATER`, **`45 + 6 * n` births/second**, and **`0.72` seconds lifetime**. The shared travel curve keeps their arrival aligned with the sheet. Their small separation outside the surface supplies spray without changing the body’s silhouette.

**What looks broken:** the advancing front at **0.3 s** still has a conspicuously straight, almost vertical cutoff. The narrow rounding region and broad front fade leave a visible “trimmed mesh” face. On release, around **1.37 s**, the departing tail briefly exposes a similar straight edge. These are localized silhouette artifacts; the early-release jump itself is not evident in the supplied sequence.

Also, the vertex displacement still contains a periodic sine wave despite the comment describing irregular ridges. I would leave it alone for this pass: at its current amplitude, it is much less distracting than the texture scale and the clean boundaries.

## An independent review (Claude Opus, no context), after iteration 3

The user: "spawn an independent opus agent to review the visual? Try to not give too many instructions that may bias it". It was told only that this is a water spray from a character's hands in a stylised 3D game seen from above, and given the game-distance, close, motion and far frames plus Magicka 2's spray as "a reference the designer likes". No scores, critiques or code.

**About 5/10.** It reads as "a blue cone attack" in play, but not yet as water: up close more like ice, frost breath or a tarp on the floor.

- **Works:** the far silhouette (narrow at the hands, a broad front) reads at a glance; the cast's growth from the hands; its width is close to the reference.
- **Doesn't:**
  1. The surface pattern reads as ice: white blotches like crushed ice or camouflage, nothing running along the flow.
  2. Flat and stuck to the floor: no height, arc or thickness, no shadow or darkening under it.
  3. Too uniform and pale: no saturated core from the hands, no deeper blue for depth.
  4. Hard edges: the round front reads as a tongue or slab; real spray comes apart at the far end.
  5. Nothing happens where it hits: no splash or foam on the goblins.
  6. The droplets look like stickers: invisible far out, separate little circles up close.
  7. The release slides forward as one slab; the last water should fall short, scatter and splash.
- **Against the reference:** it wins on value contrast and direction (a bright saturated core, a glowing source, flow along the axis, a foamy dissolving front), not detail: "It reads as pressure, while ours reads as a surface".
- **Its order of changes:** streaks and highlights along the flow with a brighter, saturated core line from the hands; a front that dissolves into foam and mist; splash and foam where it hits; more colour range (deeper blue, white only on foam and crests); on release, leftover water falling and scattering.

## Acting on the independent reviews: two more fresh reviewers (Claude Opus, no context)

The user: "Let's try acting on it and seeing if we get to a better spot". Built from the first review: streaks along the flow (the white churn had been stretched across it), a deep blue core, the front dissolving into foam and a splash of droplets thrown ahead, a darker shadow, and on release the water falling and scattering. A second fresh reviewer, the same minimal prompt: **5/10**, "a smooth, painted sheet, not a spray of water under pressure": no holes, the streaks look drawn on, droplets like rice, no pressure core at the hands, the release drifts like snow. Built from it: moving holes through the body (more at the edges and the front), foam as clumps building toward the front, a narrow bright core from the hands, droplets mostly tiny and clustered, the release dropping fast with no white (the lingering flakes were the foam particles living out their life). A third fresh reviewer: **5/10**, "a smooth blue sheet of glass or ice with white paint on it": still a surface not a volume, the pressure at the wrong end (faintest at the hands), a paper-like front, bubble-like droplets, no splash where it hits, sides too clean, the shadow too solid, the release too abrupt.

**What the three fresh reviewers agree on** (each saw only frames and the reference): it reads as a surface (glass, ice, a sheet) rather than a mass of water under pressure; the reference's brightest, densest part is a core at the hands that loosens as it goes, and ours isn't; nothing happens where it hits. They contradict each other on the shadow (wanted, then too solid) and the release (fall fast, then travel on and splash), and the score did not move (5, 5, 5) while Codex's went 4 to 8 over its own suggestions.
