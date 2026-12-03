# Codex on Arcane's beam carrying Fire, 2026-12-01

The user, on round combo-3's beams: "can you use codex to iterate with the agents until its presentable to me?" So the Fire beam (`arcane,arcane,fire,fire/force`, `game/packages/client/src/view3d/fx/beam-fire.ts`) went through a Codex loop before the user saw it again. Each round rendered the same evidence (`fx-sheet`, five moments: 0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release, close at view 9 and at the game camera, view 14) and sent it with the concept (`docs/reference/spell-concepts/beams/beam-fire-1.jpg`, ideas 1 and 3) to a Codex critic (`gpt-6.1-terra`, text only). The critic named three ranked code changes and never graded. A fresh Codex (`gpt-6.2-astra`, no history) judged round 0 against the current build as unlabelled, coin-flipped A/B sheets.

The starting point (r0) was take 3: the jet as a ray-marched volume of burning gas, not yet seen by the user. The user's notes on takes 1 and 2: "both the initial launch and hit look very uninspired. The flame ray looks too 2d and it's a bit too wide"; "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture."

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 1 | No core: give it a thin white-yellow core and discrete pulses, a narrower column; a taller hit with backwash; a nozzle that stays after the launch pop | All three, plus my own: the fire's front travels out at 26 u/s behind the sim's line (which reaches in 0.1 s) with a rolling fireball head, and an ignition fireball bursts over the body when it lands | Kept. A bug in my launch term (a signed field faded by multiplying, so it settled at 0) filled the whole box with fire: fixed by fading it by subtraction |
| 2 | Still a uniform yellow rope: a darker ramp, absorption 16 to 7, a wider core, closer pulses; a taller hit wrapping up, a shallower backwash; a smaller launch ball | The hit and nozzle as asked, the ramp darkened half as far, absorption 9, pulse spacing 1.6 | Partly: absorption 9 turned the sheath translucent and pale on the sandstone. Next round: absorption back to 15, the core moved into its own additive glow so it shows through the sheath |
| 3 | A bright cord with round beads: finer, faster, more warped noise and a stronger tear for real tongues, a darker low-density edge; the hit a taller, narrower envelope; a dimmer, narrower core | Noise, tear, edge and hit as asked; the core narrowed but dimmed less (`CORE_K` 13, not 11); the column a little wider for the tongues | Kept, then the sheath went pale yellow (dense gas at the ramp's hottest colour): I capped the sheath's heat at orange so only the core is white, and raised the core again (17) |
| judge (r4 vs r0) | Picked r4: "narrow, bright core and darker flame curls read as a focused fire jet". Not presentable: "the staff end... opens as a hollow orange puff and settles into a faint line" | A white-hot ignition star at the staff in the core glow, flickering, swelling at the launch; the launch puff burning hotter; a wider nozzle | Kept, after halving the first try's flash, which whited out the wizard |
| 5 | A smoky broken streak with a dotted centre: a continuous core with brighter, wider pulses; a body-sized hit sheath with stronger backwash; finer, less torn noise; a smaller nozzle | Core, pulses and hit as asked; a glow cap of 1.2, not 1.1; finer noise with a middle tear; the nozzle left as it was | Kept |
| judge (r6 vs r0) | Picked r6. Not presentable: "The upright plume sits in front of the goblin and keeps the same shape through the hold" | The march looks a little past the body by the hit, so the fire wraps it; the plume centred on the body, narrowing to a crown; each pulse landing swells it and flares the backwash | Kept the throb and the crown |
| judge (r7 vs r0) | Picked r7. Not presentable: "a broad, fan-shaped flare hides the goblin" | The hit gas thinner (absorption 6 where the splash dominates) and torn harder, a shorter plume, the fire's opacity capped at 0.4 where the ray lands on the body | Kept: the goblin shows through the flames |
| judge (r8 vs r0) | Picked r8: "narrow white-hot core and bright pulses read as a held beam, while the ragged orange edges and soot make it read as fire". **Presentable as a first pass: yes.** Weakest part: the flame spreading round the body and splashing back is hard to tell apart at game distance | Stopped | |

Four critic rounds and four judge verdicts in all; the loop stopped when the judge picked the current build and said yes.

**Where I disagreed with the critic.** It darkened the ramp to a peak of 1.5 and cut absorption to 7 (round 2): on the pale sandstone that turned the jet into a translucent pale rope, so I went back up. It shrank the launch ball (round 2) and the nozzle (round 5), but the user had called the launch "uninspired" and the judge then named the staff end as the biggest problem, so I kept both large. Twice it dimmed the core (rounds 3 and 5): I took the shape and kept most of the brightness. As in the Life loop, the critic shown stills drifts darker, and the blind judge picked the brighter, more readable build each time.

**Lessons.** In a ray-marched flame on pale stone, the white-hot part works best as its own additive term (the core and the ignition star), not as the gas ramp's hottest end; the gas itself should peak at saturated orange with real opacity and darken to soot at thin edges. A signed density field must be faded by subtracting, never by multiplying toward 0. Fire on a body needs to be see-through over the body itself, or it reads as a blanket over the target.

Final clip: `game/shots/fx/cb3-fire-final.mp4` (frames `cb3-fire-final-clip.png`).

## The critic prompt (the same every round)

```
Do not generate images. Do not edit files. Answer in text only.

You are critiquing a real-time spell effect in a top-down co-op wizard game (Three.js, WebGL2). The spell: Arcane's beam carrying Fire (recipe arcane,arcane,fire,fire). The wizard holds a straight beam from his staff to the first thing it hits (here a goblin); the goblin it holds catches fire. The rule: when Arcane's beam carries a second element, that element dominates the look. "arcane+fire is a fire beam, not an arcane beam infused with fire." Arcane gives only the shape (a straight held line, its timing, travelling pulses, maybe a bulge at the staff).

Attached images:
1. The close sheet (camera view 9): five moments of the same cast: t=0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release.
2. The same five moments at the game camera (view 14), which is how players see it.
3. The concept sheet. Ideas 1 (top left) and 3 (top right) are the target: a welding jet of flame with a white-hot core and white-hot pulses racing down it, flame licks peeling off it, the hit goblin engulfed, dark smoke trailing.

The user's verbatim notes on earlier takes of this beam:
- Take 1 (a flat flame band on the line): "fire looks decent, but both the initial launch and hit look very uninspired. The flame ray looks too 2d and it's a bit too wide."
- Take 2 (painted flame sprites round the band, a launch burst and a hit splash of sprites): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture. Maybe try shaderskills?"
This build (take 3): the jet is a ray-marched volume of burning gas. General rules: no flat stretched band, no strings of small sprites; the staff end must look good while the beam runs; launch and hit must be real moments (the hit answers what was hit, spreads over the body, splashes back; never a stamp); width near a thin beam; on pale sandstone, colours far above 1 wash to white, so keep a dark edge or dark detail so it reads.

Fire's element card:
- Palette: white-yellow at the source, through orange to a deep red going out, with near-black soot and smoke. Lights warm orange.
- Material: ray-marched burning gas, hollow bright-edged flames, dark smoke, ash flakes.
- Motion: rapid and raging, never drifting. Flames grow and redden as they travel.
- Residue: ash flakes fluttering down, soot.
- On bodies: Burning is a gas sheath, thick low, a crown of tongues past the head.

The code: game/packages/client/src/view3d/fx/beam-fire.ts (the FireVolume shader VOL_FRAG, its gas() density field and gasRamp, and FireVolume.update for the uniforms). You may read it and game/packages/client/src/view3d/fx/beam-core.ts (the BeamFrame contract).

The ask: Name the three changes that would most improve it, ranked, each as an exact code change in beam-fire.ts (what to change, to what values) and what it fixes in the image. Don't score it.
```

## The judge prompt (the same every verdict; A and B coin-flipped)

```
Do not generate images. Do not edit files. Answer in text only.

You are judging two versions of a real-time spell effect in a top-down co-op wizard game (Three.js). The spell: Arcane's beam carrying Fire. The wizard holds a straight beam from his staff to the first thing it hits (here a goblin); the goblin it holds catches fire. The rule: when Arcane's beam carries a second element, that element dominates the look: "arcane+fire is a fire beam, not an arcane beam infused with fire." Arcane gives only the shape (a straight held line, its timing, travelling pulses).

Fire's element card: palette white-yellow at the source through orange to deep red going out, with near-black soot and smoke; material ray-marched burning gas, bright-edged flames, dark smoke; motion rapid and raging, never drifting; on bodies a gas sheath with a crown of tongues.

The art director's notes on earlier versions of this beam:
- "fire looks decent, but both the initial launch and hit look very uninspired. The flame ray looks too 2d and it's a bit too wide."
- "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture."
General rules: no flat stretched band; the staff end must look good while the beam runs; launch and hit must be real moments (the hit spreads over the body and splashes back, never a stamp); keep it narrow; on pale sandstone keep dark detail so it reads.

Images, in order:
1. A, close camera: five moments of one cast: t=0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release.
2. A, the same five moments at the game camera (how players see it).
3. B, close camera, same moments.
4. B, game camera, same moments.
5. The concept sheet: ideas 1 (top left) and 3 (top right) are the target: a welding jet of flame with a white-hot core and white-hot pulses, flame licks, the goblin engulfed, dark smoke.

Which is better, A or B, and why (two lines)? Then: is the better one presentable to the game's art director as a first pass, judged against the concept and the notes: yes or no, and if no, the single biggest problem. Do not generate images; text only.
```

## Critic, round 1

1. **Give the jet a narrow, visible hot core and distinct travelling pulses.** In `VOL_FRAG`, replace `radiusAt` with:

   ```glsl
   float radiusAt(float u) {
     float q = clamp(u / max(uLen, 0.5), 0.0, 1.0);
     return uW * (0.18 + 0.62 * smoothstep(0.0, 0.6, u)) * (0.95 + 0.3 * q);
   }
   ```

   Then, in the march loop, immediately after the `vec3 em = ...` line, add:

   ```glsl
   float q = clamp(l.x / max(uLen, 0.5), 0.0, 1.0);
   float yc = 0.12 * q * q * uW * 4.0;
   float radial = length(vec2(l.y - yc, l.z)) / max(radiusAt(l.x), 0.001);
   float core = 1.0 - smoothstep(0.08, 0.35, radial);
   float phase = fract((l.x - uClock * uV * 0.9) / uSurgeSp);
   float pulse = smoothstep(0.70, 0.82, phase)
               * (1.0 - smoothstep(0.90, 0.99, phase));
   float along = smoothstep(0.05, 0.35, l.x)
               * (1.0 - smoothstep(uLen - 0.1, uLen + 0.2, l.x));
   em = mix(em, vec3(3.0, 2.4, 1.15), core * along * (0.35 + 0.65 * pulse));
   ```

   The current jet reads as a broad, mostly uniform orange tube, especially at game camera distance. The smaller radius leaves room for its noisy edge, while the thin yellow-white core and discrete pulses give it the welding-jet structure in concepts 1 and 3. The pulse color stays warm and retains orange around it; it does not introduce an Arcane-colored line.

2. **Turn the hit from a small end blob into a taller impact with backwash.** Replace the `hu`, `hp`, and `splash` declarations in `gas()` with:

   ```glsl
   float hu = u - uLen;
   // A tall impact envelope, centered slightly toward the incoming jet.
   vec3 hp = vec3((hu + 0.12) / 0.48,
                  (l.y - 0.38) / 0.82,
                  l.z / 0.42);
   float impact = (1.0 - length(hp)) * 1.35;

   // Hot gas kicked back along the beam and upward from the impact.
   float back = clamp(-hu, 0.0, 1.0);
   vec3 bp = vec3((hu + 0.42) / 0.65,
                  (l.y - (0.30 + 0.35 * back)) / 0.38,
                  l.z / 0.30);
   float backwash = (1.0 - length(bp)) * 0.85;

   float splash = mix(-3.0, max(impact, backwash) - 1.8 * uAfter, uHit);
   ```

   This gives the contact a taller, irregular flame envelope and a plume pushing back into the jet. In the sheet, the beam currently ends in a small spark and a narrow strip below the goblin; this makes the held hit a more consequential moment. The existing scene-depth clipping still prevents this volume from drawing through the body, so a complete sheath around its far side would require separate body-aware work.

3. **Keep a compact nozzle flame at the staff after the launch burst.** Replace the current `age` and `pop` calculation in `gas()` with:

   ```glsl
   float age = max(uAge, 0.0);
   float launchRadius = 0.18 + 1.5 * min(age, 0.12);
   float launch = (1.0 - length(vec3(u - 0.12, l.y, l.z)) / launchRadius)
                * (1.0 - smoothstep(0.08, 0.22, age));
   float nozzle = (1.0 - length(vec3((u - 0.12) / 0.24,
                                      l.y / 0.14,
                                      l.z / 0.14))) * 0.8;
   float pop = max(launch * 1.25, nozzle * uOn) - 1.8 * uAfter;
   ```

   The current `pop` disappears entirely after launch, leaving the steady beam to start as a blunt, narrow tube. This makes the first moment a short expanding burst, then leaves a small turbulent bulge feeding the jet for the held cast.

These are proposed starting values from the supplied images and code; I haven’t rendered them, so their final brightness and proportions need visual checking at view 14.

## Critic, round 2

1. **Give the jet a visible hot spine and pulses, with a darker flame edge.** In `VOL_FRAG`, replace the five `gasRamp` colors with:

   ```glsl
   vec3 c0 = vec3(1.5, 1.15, 0.42), c1 = vec3(1.3, 0.55, 0.06),
        c2 = vec3(0.9, 0.20, 0.015), c3 = vec3(0.42, 0.045, 0.008),
        c4 = vec3(0.055, 0.008, 0.004);
   ```

   Change the absorption coefficient from `16.0` to `7.0`, and replace the core calculation and emission mix with:

   ```glsl
   float core = 1.0 - smoothstep(0.12, 0.48, radial);
   ```

   ```glsl
   em = mix(em, vec3(2.2, 1.8, 0.95),
            core * alongC * (0.65 + 0.35 * pls));
   ```

   Set `uSurgeSp` to `1.3` in the uniform defaults. The current running beam reads as a broad, mostly uniform yellow rope; its pulses and dark fire structure are hard to pick out at game scale. Lower absorption lets the interior contribute, while the narrower bright spine, closer pulses, and red edge should make it read as a welding jet. These are starting values to verify in the game’s tone mapping.

2. **Make the hit wrap upward and splash back, instead of forming a compact orange blob at the contact.** Replace `hp`, `impact`, `bp`, and `backwash` in `gas()` with:

   ```glsl
   vec3 hp = vec3((hu + 0.04) / 0.50,
                  (l.y - 0.48) / 0.95,
                  l.z / 0.50);
   float impact = (1.0 - length(hp)) * 1.25;

   float back = clamp(-hu, 0.0, 1.0);
   vec3 bp = vec3((hu + 0.48) / 0.85,
                  (l.y - (0.24 + 0.50 * back)) / 0.30,
                  l.z / 0.34);
   float backwash = (1.0 - length(bp)) * 0.95;
   ```

   This extends the gas higher over the goblin and sends a shallower tongue back along the incoming jet. It should make the held hit and ignition read as flame spreading from contact, rather than a fireball parked in front of the target. `BeamFrame` supplies the hit point but no body dimensions, so this remains an approximation, not an anatomically fitted sheath; depth clipping can also hide gas behind the goblin.

3. **Replace the oversized travelling launch ball with a compact nozzle that remains connected to the jet.** In `gas()`, change the launch radius expression and the nozzle and head sizes to:

   ```glsl
   float launch = (1.0 - length(vec3(u - 0.10, l.y, l.z)) /
                   (0.12 + 1.2 * min(age, 0.14)))
                  - 3.0 * smoothstep(0.08, 0.22, age);

   float nozzle = (1.0 - length(vec3((u - 0.16) / 0.32,
                                     l.y / 0.12, l.z / 0.12))) * 0.9;

   float headR = uW * 1.15;
   ```

   The first frame currently shows a large detached-looking puff, while the steady-state staff end lacks a clear, purposeful origin. A smaller leading head and short tapered nozzle should make the launch feel directed and keep the running jet anchored to the staff without adding sprites.

These are proposed edits only; I have not changed files or rendered the result.

## Critic, round 3

1. **Give the jet a darker, more broken flame envelope.** In `gas()`, replace the noise coordinates, warp and tear calculation with:

   ```glsl
   vec3 np = vec3((u - uClock * uV) * 2.0,
                  (l.y - uClock * 2.4) * 3.8,
                  l.z * 3.8);
   vec3 wq = np * 0.55 + 2.3;
   np += (vec3(vnoise3(wq), vnoise3(wq + 4.7),
               vnoise3(wq + 9.1)) - 0.5) * 1.8;
   float n = fbm3(np * 1.4);
   float tear = mix(0.45, 2.8, smoothstep(0.0, 0.8, u));
   ```

   Then change the emission threshold in the march from `smoothstep(0.04, 0.32, g.x)` to `smoothstep(0.12, 0.48, g.x)`, and change the `c3` and `c4` ramp colours to:

   ```glsl
   c3 = vec3(0.35, 0.025, 0.004),
   c4 = vec3(0.025, 0.004, 0.002);
   ```

   The running beam currently reads mostly as a bright cord with rounded orange beads. Finer, stronger disruption and a darker low-density edge should make the gas read as raging flame against the sandstone, without widening the underlying column.

2. **Make contact spread along the goblin instead of forming a large ball in front of it.** Replace the impact and backwash fields in `gas()` with:

   ```glsl
   vec3 hp = vec3((hu + 0.02) / 0.32,
                  (l.y - 0.55) / 0.85,
                  l.z / 0.38);
   float impact = (1.0 - length(hp)) * 1.5;

   float back = clamp(-hu, 0.0, 1.0);
   vec3 bp = vec3((hu + 0.38) / 0.65,
                  (l.y - (0.18 + 0.55 * back)) / 0.22,
                  l.z / 0.28);
   float backwash = (1.0 - length(bp)) * 0.8;
   ```

   In the ignition `burst` expression, change `2.6 * min(ig, 0.3)` to `1.5 * min(ig, 0.3)`. This should reduce the prominent round flare at 0.2–1.2 seconds and favour a taller contact envelope with a narrower splash back along the beam. The march stops at scene depth, so this alone cannot wrap gas around the hidden side of the goblin; the existing body-burning effect must supply that part.

3. **Tighten the sustained nozzle and make the travelling hot pulses less like oversized beads.** Replace the `nozzle` and core calculations with:

   ```glsl
   float nozzle = (1.0 - length(vec3(
     (u - 0.10) / 0.22, l.y / 0.09, l.z / 0.09
   ))) * 0.75;
   ```

   ```glsl
   float pls = smoothstep(0.74, 0.82, ph)
             * (1.0 - smoothstep(0.88, 0.96, ph));
   float core = (1.0 - smoothstep(0.0, mix(0.16, 0.29, pls), radial))
              * alongC * (0.45 + 0.55 * pls);
   ```

   Change `CORE_K` from `16` to `11`, and the glow colour from `vec3(2.2, 1.85, 1.0)` to `vec3(1.7, 1.35, 0.65)`. This should keep a compact staff attachment while giving the orange gas more room to read around the white-hot thread, especially at game camera distance. The pulses remain bright, but occupy less of the beam.

These are proposed starting values based on the stills and shader; they need an in-game render to confirm their appearance through the actual tone mapping and animation.

## Critic, round 5

The biggest gap is that the running effect reads as a smoky, broken streak with a dotted center. The concept reads as a continuous, narrow welding flame whose hot pulses and impact are easy to pick out even at game-camera scale.

1. **Give the jet a continuous core and more distinct pulses.** In `VOL_FRAG`, replace the `pls`, `core`, and final glow lines with:

   ```glsl
   float pls = smoothstep(0.65, 0.79, ph)
             * (1.0 - smoothstep(0.87, 0.98, ph));
   float core = (1.0 - smoothstep(0.0, mix(0.20, 0.42, pls), radial))
              * alongC * (0.8 + 1.2 * pls);
   ```

   ```glsl
   glow = min(glow, 1.1);
   colr += glow * vec3(1.6, 1.25, 0.65);
   acc = max(acc, min(glow, 1.0));
   ```

   This raises the core between pulses while making the pulses wider and brighter relative to it. The lower final glow cap limits washout against the sandstone. It should replace the dotted-looking thread in both views with a readable continuous line and identifiable traveling hot surges.

2. **Turn the impact into a taller, body-sized flame sheath with stronger backwash.** In `gas()`, replace the impact and backwash fields with:

   ```glsl
   vec3 hp = vec3((hu + 0.04) / 0.40, (l.y - 0.65) / 0.95, l.z / 0.46);
   float impact = (1.0 - length(hp)) * 1.9;

   float back = clamp(-hu, 0.0, 1.0);
   vec3 bp = vec3((hu + 0.42) / 0.75,
                  (l.y - (0.22 + 0.55 * back)) / 0.30,
                  l.z / 0.34);
   float backwash = (1.0 - length(bp)) * 1.2;
   ```

   This gives the hit more presence around and above the goblin and sends more flame back into the jet. Currently the sustained hit is mostly a bright patch with a downward-looking flame; it does not yet have the engulfing crown shown in the concept. This remains a fixed envelope at the beam endpoint, not body-conforming geometry, and the scene-depth test will still hide gas behind the goblin.

3. **Make the flame envelope less sooty and more directional, and keep the running nozzle compact.** In `gas()`, replace the noise coordinates, tear, and nozzle with:

   ```glsl
   vec3 np = vec3((u - uClock * uV) * 2.8,
                  (l.y - uClock * 3.2) * 5.0,
                  l.z * 5.0);
   ```

   ```glsl
   float tear = mix(0.35, 1.8, smoothstep(0.0, 0.8, u));
   ```

   ```glsl
   float nozzle = (1.0 - length(vec3((u - 0.08) / 0.16,
                                      l.y / 0.07, l.z / 0.07))) * 0.75;
   ```

   The reduced tear should keep the thin jet connected instead of dissolving into dark, chunky patches; the faster, finer field should give its edge more active flame detail. The smaller nozzle addresses the conspicuous pale blob at the staff while preserving the separate launch burst. These are starting values to verify in motion: the sheets alone cannot show whether the licks race convincingly or whether the pulses remain distinct frame to frame.

## Judge verdicts

### A = r4, B = r0

A. At game distance its narrow, bright core and darker flame curls read as a focused fire jet. B reads as a wide, flat ribbon.  
A also gives the hit more force: flame curls back from the goblin and rises around its torso.

**No.** The biggest problem is the staff end. It opens as a hollow orange puff and settles into a faint line, so the concept’s white-hot point of ignition never reads.

### A = r0, B = r6

**B.** Its narrow white-hot core and bright pulses stay legible at game distance. A reads as a broad, flat strip of flame.  
B also gives the launch a distinct flare and the jet a darker orange edge that stands out against the sandstone.

**No.** The biggest problem is the hit. The upright plume sits in front of the goblin and keeps the same shape through the hold. The concept calls for fire to wrap the body, crown the head, and splash back toward the staff.

### A = r0, B = r7

B. At game distance, its narrow white-hot core and distinct pulses hold a straight line, while the dark orange flame edges stay visible against the sandstone.
B also gives the launch a distinct flare. A reads as a wide, flat ribbon from launch through contact.

**Presentable as a first pass? No.** B’s hit is the biggest problem. From 0.2 to 1.2 seconds, a broad, fan-shaped flare hides the goblin. The concept keeps its silhouette readable as flames wrap its body and splash back toward the staff.

### A = r8, B = r0

A. At game distance its narrow white-hot core and bright pulses read as a held beam, while the ragged orange edges and soot make it read as fire.  
A also launches with a compact flare. B already looks like a wide, flat strip at 0.05 s and keeps that silhouette through the hit.

**Yes, as a first pass.** The weakest part is the held impact. The goblin visibly burns, but the flame spreading around its body and splashing back toward the staff is hard to distinguish at game distance.
