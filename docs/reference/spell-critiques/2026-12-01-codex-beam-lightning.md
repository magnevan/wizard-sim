# Codex on the Lightning beam (Arcane + Lightning, combo-3), 2026-12-01

The user: "can you use codex to iterate with the agents until its presentable to me?" So the Lightning beam
(`game/packages/client/src/view3d/fx/beam-lightning.ts`) went through six rounds with a Codex critic (`gpt-6.1-terra`,
text only, shown the close and game-camera sheets and the concept `docs/reference/spell-concepts/beams/beam-lightning-1.jpg`)
and three blind A/B verdicts from a fresh Codex judge (`gpt-6.2-astra`, no history, A and B ordered by a coin flip).
The evidence each round was the same cast, `arcane,arcane,lightning,lightning/force`, at t = 0.05, 0.2, 0.6, 1.2 and 1.7 s, in
view 9 (close) and view 14 (game camera); the sheets are `game/shots/fx/lightning-r<N>-close.png` and `-game.png`.

Round 0 was the first pass (`lightning-5`): a white core with a ray-marched violet tube of veined air round it, and
3D bolts (filaments round the core, floor bolts, staff crackle, a launch starburst, filaments crawling over the hit).

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 1 | The beam is a smooth pink-white wash: sharper veins, darker volume, cut the smooth glow, lower whites to 1.0; longer, more frequent filaments, some rooted at the staff; spread the hit over the goblin | Veins sharper, volume darker, glow cut; filaments 5+n, 1.3 to 3.5 u, 30% from the staff; more twins; hit crawlers 6+n, wider | Kept; whites kept at 1.3, not 1.0 |
| 2 | Widen the core for the game camera; drop the floor strip and halve the glow; add forks off the filaments | Core 0.9x, floor strip off, glow 0.08, forks on 70% | Kept. I also pulled the dark indigo edge in: at 5x core width it had been the violet smear under the beam |
| 3 | Answering the judge's "contrast": a narrow, denser violet volume; shorter, forward staff crackle; hit filaments start at the contact and run to the floor | R = 3x core, base air alpha 0.22; staff crackle shorter; launch 5 forks; hit filaments from the contact | Kept. Found two more problems myself: the veins lit everything (fbm sits near 0.5, so the plain ridge was bright everywhere; stretched to thin lines), and the soft wide white core was the milky band (split into a crisp white line inside a lavender sheath) |
| 4 | Contrast again: a dark violet rim round the rail and round every bolt; longer forks on 90%, more floor strikes; sharp rail ends at the staff and the body; jagged hops at the hit | All of it | Kept; then deepened the sheath to blue-violet and the rim to #4a2aa0 after the judge still saw pale-on-pale |
| 5 | The violet strip dominates: a wider white centre, a narrower rim; fewer, wider-flung filaments with coarser kinks; more, thinner hit arcs, half grounding, a smaller knot | Core 0.65, rim 1.7; filaments 4+n, radius 0.25 to 0.6; hit arcs 9+n | Kept. Then, for the judge's "flat uniform lavender strip", a thinner white line and a violet sheath charged in stretches that change on each beat |
| 6 | The filaments form a regular triangular cage: finer, more branched bolts (6+n, 9 kinks a unit, a second fork); the hit spread over the body; a crackling staff origin; the host's flare and sparks lowered | All of it, flare and sparks a little brighter than asked | Kept (final) |

**Blind verdicts** (A/B by coin flip, the first pass against the current build):

| After round | Picked | Presentable? | The single biggest problem |
|---|---|---|---|
| 2 | current | no | contrast: the white core and pale forks merge with the light floor; wants a narrow deeper-violet band |
| 4 | current | no | contrast: core and forks the same pale value; deeper violet round the white core |
| 6 (final) | current | no | silhouette: too many equally bright zigzags crowd the middle into a thick braid; the concept keeps a thin white core visible between flashes |

The judge chose the current build over the first pass every time and never said yes. The loop stopped after the sixth critic round, as the
brief says. The objections moved from "too pale" to "a flat strip" to "too busy". The next step is probably fewer, brighter
filaments (back to about 4+n) with a hierarchy (one main bolt a beat, the rest dimmer), so the white core shows between flashes.

**Where I disagreed with the critic.** It lowered the whites to 1.0 in rounds 1, 2, 3 and 4 and the host's flare and sparks
in round 6. I kept them at 1.15 to 1.4 for readability, which is the usual drift of a critic shown stills. In round 5 it asked for a lighter, less
saturated sheath (0.42, 0.32, 0.78). I kept it more saturated (0.36, 0.24, 0.85) because the blind judge had twice asked for deeper violet.

Not drawn: the chain bolt to the next goblin. The sim's beam doesn't chain and the beam's frame carries no second target.

## The prompts

The critic's prompt (round 1; later rounds swapped the "builder's own open doubts" paragraph for a "since the last
critique" line, given below), then the judge's prompt (the same each time), then every answer.

### Critic, round 1

```text
Do not generate images. Do not edit files. Answer in text only.

You are critiquing a real-time 3D spell effect in a top-down co-op wizard game (Three.js, custom GLSL).

The spell: Arcane + Lightning, a held beam. The wizard holds a straight beam from his staff to the first thing it hits (here a goblin); it does damage while held, and it ends when he lets go. The rule the art director set: when Arcane's beam carries a second element, THAT element dominates the look ("arcane+fire is a fire beam, not an arcane beam infused with fire"). Arcane only gives the shape: a straight held line from the staff to what it hits, its timing, travelling pulses. So this must read as a lightning/electric beam at a glance, not as the plain magenta Arcane beam and not as Lightning's own separate held arc spell.

Attached images:
1. Close sheet (camera view 9): five moments of the same cast, labelled t = 0.05 s (the launch), 0.2 s and 0.6 s (running), 1.2 s (the hit held on the goblin), 1.7 s (after release).
2. Game-camera sheet (view 14, the actual in-game camera): the same five moments.
3. The concept sheet (six concept ideas; the chosen direction is idea 1 top-left, "the charged rail": a straight white core with jagged bolts flashing round it and small bolts jumping to the floor).

The art director's notes on the sibling Fire beam, which apply here too: "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." So: no flat stretched band (it must read as a volume in 3D); no strings of small sprites dressing the beam; the staff end must look good while the beam runs, not only at launch; launch and hit must be inspired (the hit answers what was hit, spreads over the body, never a stamp); width near the plain Arcane beam's (Fire was "a bit too wide"); on the pale sandstone floor, colours far above 1 wash to white, so keep colours near 1 with real alpha and a dark edge or dark detail so it reads.

Lightning's element card (the target):
- Palette: white cores in a pale lavender glow (#c7a8ff, ramp #ffffff -> #4a2aa0); charged air a deeper violet. Lights lavender.
- Material: jagged bolts that split and rejoin, parallel twin streaks, forks ending in the air; ionised air as a glowing veined haze; hair-thin filaments round a hit.
- Motion: still frames that die. A bolt never moves once fired; it flashes and fades as an afterimage; new ones fire on jittered beats. More runes, thicker and more branched bolts.
- Residue: haze along each recent bolt's path (about 1.6 s).
- On bodies: arcs crawling over the body to the floor.
Earlier user verdicts on Lightning: moving bolts "look like a rope wiggling" (bad); veined haze "tex 3 is perfect".

The code: game/packages/client/src/view3d/fx/beam-lightning.ts (the look: its line shader LINE, and LightningParts, which builds 3D bolt geometry on the CPU each frame). The shared contract is game/packages/client/src/view3d/fx/beam-core.ts (LINE_HEAD / beamTerms, BeamFrame). The host, arcane.ts in the same folder, also draws a floor strip, a staff flash and hit sparks in the colours of the look's `pal`. You may read these files.

The builder's own open doubts: a faint violet-pink soft band along the beam that may read as the flat band; the veined haze being too subtle at the game camera; the filaments maybe too few/short compared with the concept.

The ask: Name the three changes that would most improve it, ranked, each as an exact code change in game/packages/client/src/view3d/fx/beam-lightning.ts (what to change, to what values) and what it fixes in the image. Don't score it.
```

### Critic, round 2: the changed line

```text
Since the last critique the builder made: veins pow 10 and darker violet volume, smooth glow cut (0.18 colour, 0.16 alpha), core white kept at 1.3 (not 1.0: the builder keeps brightness), 5+n filament slots, longer filaments (1.3 to 3.5 u, 30% rooted at the staff), more twin streaks, 4 staff crackle slots, 6+n hit crawlers spread wider, grounding bolts 6 a second. The builder now worries the straight white core reads weaker at the game camera, and a faint pinkish soft band still runs along under the beam.
```

### Critic, round 3: the changed line

```text
Since the last critique the builder made: core 0.9x uCore wide, core colour 1.3 (kept bright), floor strip off, smooth glow cut to 0.08, a fork off 70% of filaments, and the dark indigo edge pulled in to hug the core (it was making a wide violet smear under the beam). A blind reviewer now says the biggest problem is contrast: "the white core and pale forks merge against the light floor. A narrow band of deeper violet charged air would separate them and keep the beam thin." Address that first.
```

### Critic, round 4: the changed line

```text
Since the last critique the builder made: a denser, veined violet volume (R = 3x core width + 0.035, base air alpha 0.22, veins stretched to thin lines), the core split into a crisp white line inside a lavender sheath (a soft wide white core read as a milky band), whites 1.15, staff crackle shorter and forward, a smaller launch starburst (5 forks, 0.4 to 1.0 u), hit filaments now start at the contact point and every third runs down to the floor. A blind reviewer earlier said the biggest problem was contrast against the pale floor (white core and pale forks merging with it).
```

### Critic, round 5: the changed line

```text
Since the last critiques the builder made: a dark violet rim (#4a2aa0-ish) round a deeper violet sheath round a crisp white line; bolts now white core, blue-violet glow, dark violet rim, all covering; longer filaments with forks on 90%, more frequent floor strikes; sharp rail ends at the staff and the body; hit filaments start with a jagged hop from the contact and some run jagged to the floor. A blind reviewer said the previous version (paler) lacked contrast: "the core and forks are nearly the same pale value, so they merge against the light floor"; this round answers that. Check the new violet does not read as the plain magenta Arcane beam.
```

### Critic, round 6: the changed line

```text
Since the last critiques the builder made: a wider white core and narrower rim, fewer filaments (4+n) set further out with coarser kinks and fewer twins, more and thinner body arcs with half of them grounding, a smaller hit knot. Then a blind reviewer said the held beam read as "a flat, uniformly wide lavender strip; the concept's thin white core leaves room for the branching bolts to define the silhouette", so the builder thinned the white line, narrowed the violet sheath and made it charged in stretches that change on each beat (some lengths glow, some fall back to the bare white line).
```

### Judge

```text
Do not generate images. Do not edit files. Answer in text only.

You are judging a real-time 3D spell effect in a top-down co-op wizard game.

The spell: Arcane + Lightning, a held beam. The wizard holds a straight beam from his staff to the first thing it hits (here a goblin); it damages while held and ends when he lets go. The art director's rule: when Arcane's beam carries a second element, that element dominates the look ("arcane+fire is a fire beam, not an arcane beam infused with fire"). Arcane only gives the shape (a straight held line, its timing, travelling pulses). So this must read as an electric/lightning beam at a glance, not as a plain magenta Arcane beam.

Lightning's element card: white cores in a pale lavender glow (#c7a8ff, ramp #ffffff -> #4a2aa0), charged air a deeper violet; jagged bolts that split and rejoin, parallel twin streaks, forks ending in the air; ionised air as a glowing veined haze; hair-thin filaments round a hit. Motion: still frames that die (a bolt never moves once fired; it flashes and fades; new ones fire on jittered beats). On bodies: arcs crawling over the body to the floor.

The art director's notes on the sibling Fire beam, which apply here too: "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." So: no flat stretched band; no strings of small sprites dressing the beam; the staff end must look good while the beam runs; launch and hit must be inspired (the hit spreads over the body, never a stamp); width near a thin beam's ("a bit too wide" was a complaint); on the pale floor, colours must not wash to white, and it needs dark detail to read.

Images:
1. A, close camera: five moments of one cast (t = 0.05 s launch, 0.2 and 0.6 running, 1.2 hit held, 1.7 after release).
2. A, game camera (the real in-game view): the same five moments.
3. B, close camera: same five moments.
4. B, game camera: same five moments.
5. The concept sheet; the chosen direction is idea 1, top-left (a straight white core with jagged bolts flashing round it and small bolts to the floor).

Which is better, A or B, and why (two lines)? Then: is the better one presentable to the game's art director as a first pass, judged against the concept and the notes: yes or no, and if no, the single biggest problem.
```

## The answers

### Critic, round 1

1. **Replace the smooth pink beam wash with visible, darker veined air.** In `LINE`, make the veins easier to see without widening the tube, and reduce the smooth glow that competes with them:

   ```glsl
   // In lVeins:
   return pow(r, 10.0); // was 16.0

   // In the ray-march loop:
   vol += (vec3(0.55, 0.42, 0.90) * v * 0.9
         + vec3(0.10, 0.05, 0.30) * 0.035) * env * w;
   va += (v * 1.1 + 0.015) * env * w;

   // Core and glow colours:
   vec3 white = vec3(1.0, 0.98, 1.0), lav = vec3(0.72, 0.62, 1.0);

   // Replace the smooth-glow contribution:
   c += mix(vec3(0.20, 0.10, 0.45), lav, glow * glow) * glow * 0.18 * flick;
   a = max(a, glow * 0.16);
   ```

   Also change `vec3(1.5, 1.45, 1.7)` to `vec3(1.0, 0.98, 1.0)` and `vec3(0.6, 0.5, 1.3)` to `vec3(0.72, 0.62, 1.0)` in `FRAG`. The running frames currently have a soft, nearly uniform pink-white stripe; these changes give the existing ray-marched volume more visible violet structure and reduce clipping against the floor. Keep the existing tube radius and dark edge.

2. **Make the rail’s electric filaments longer and more frequent, including at the staff.** In `LightningParts.update`, change:

   ```ts
   const slots = 5 + n; // was 3 + n
   ```

   In the filament `beats` callback, replace the length and start calculation with:

   ```ts
   const l = Math.min(len, 1.3 + 2.2 * hash(sd + 1));
   const s0 = hash(sd + 2) < 0.3 ? 0 : hash(sd + 6) * Math.max(0, len - l);
   const th = hash(sd + 3) * 6.2832;
   ```

   Change the twin-streak threshold to `0.45 + 0.05 * n`, and change the steady staff loop from `j < 2` to `j < 4`. This makes more of the straight core visibly surrounded by split-and-rejoining electricity, with some strikes rooted at the staff during the held cast. The existing beat seeds still make each bolt hold still and fade; they do not turn into a moving rope.

3. **Make the hit spread over the goblin instead of concentrating at the endpoint.** In the hit block, change the body-crawler loop and its angular and height spans:

   ```ts
   for (let j = 0; j < 6 + n; j++) {
   ```

   ```ts
   const th2 = th1 + (hash(sd + 2) - 0.5) * 3.6;
   const h1 = BODY.lo + (BODY.hi - BODY.lo) * hash(sd + 3);
   const h2 = Math.max(BODY.lo, Math.min(
     BODY.hi, h1 + (hash(sd + 4) - 0.5) * 1.6
   ));
   ```

   Change the body-to-floor beat rate from `3.5` to `6`, and reduce the shader’s endpoint knot multiplier from `0.8` to `0.45`. At game scale the current impact mostly reads as a small bright point; longer, more numerous crawlers and more frequent grounding should make the goblin visibly carry the charge.

These are proposed starting values, not verified renders. The existing body geometry is explicitly goblin-sized, so the third change will need a target-specific body shape to fit differently sized enemies. The current haze also re-strikes as a whole; these changes do not implement the card’s 1.6-second residue along individual recent bolt paths.

### Critic, round 2

1. **Make the straight rail readable at game-camera scale.** In `LINE`, change the core width and color to:

   ```glsl
   float cw = uCore * 0.9 * (1.0 + 0.5 * T.pulse + 1.0 * T.bulge) + 0.008;
   ```

   ```glsl
   vec3 white = vec3(1.0), lav = vec3(0.72, 0.62, 1.0);
   ```

   Replace the core contribution with:

   ```glsl
   c += white * core * min(1.0, flick * (1.0 + 0.25 * T.pulse));
   a = max(a, core * 0.95);
   ```

   The current `uCore * 0.5` leaves the rail competing with the jagged streaks in the game-camera sheet. Increasing its width gives the eye a continuous straight line to follow, while reducing pulse and staff bulging keeps the overall beam controlled. Keeping the core near 1 makes width and contrast do the work instead of extra brightness washing into the sandstone.

2. **Remove the smooth floor band and reduce the uniform glow around the rail.** In `pal`, change:

   ```ts
   floor: [0, 0, 0],
   ```

   In `LINE`, change the glow contribution to:

   ```glsl
   c += mix(vec3(0.12, 0.06, 0.32), lav, glow * glow) * glow * 0.08 * flick;
   a = max(a, glow * 0.08);
   ```

   This removes the host’s continuous colored floor strip for this look and halves the line’s smooth glow, leaving the ray-marched veins and discrete floor bolts to describe charged air. The soft pinkish band in the sheet could include contributions from both layers, so this is a targeted first adjustment, not a certain attribution from the image alone.

3. **Give the running bolts visible forks instead of relying on parallel zigzags.** Immediately after `B.line(pts, W, k * on);` in the filament loop, add:

   ```ts
   if (hash(sd + 7) < 0.7 && pts.length > 4) {
     const i = 1 + Math.floor(hash(sd + 8) * (pts.length - 3));
     const p = pts[i];
     const dir = norm(add(d, radial(th + 0.8 + hash(sd + 9) * 1.4), 1.2));
     const end = add(p, dir, 0.35 + 0.45 * hash(sd + 10));
     B.line(jag(p, end, sd + 70, 0.5, 0.08), W * 0.65, k * on * 0.8);
   }
   ```

   These branches share their parent bolt’s existing flash-and-fade beat, so they remain still rather than wriggling. They break up the current bundled, mostly parallel streaks and make the electrical material more legible without widening the continuous beam or adding sprite decorations.

These are proposed starting values based on the supplied sheets and code; they need a game-camera motion check, especially for core width and the remaining contribution from the host’s lighting.

### Critic, round 3

1. **Give the rail a narrow, darker violet volume.** In [beam-lightning.ts](../../../game/packages/client/src/view3d/fx/beam-lightning.ts), keep the ray-marched veins, but make the unlit charged air carry enough opacity to darken the sandstone. In `LINE`, change `R` and the two accumulation lines to:

   ```glsl
   float R = (uCore * 3.0 + 0.035) * (1.0 + 0.35 * T.bulge) * (1.0 + 1.2 * uAfter);
   ```

   ```glsl
   vol += (vec3(0.55, 0.42, 0.9) * v * 0.7
         + vec3(0.08, 0.035, 0.22) * 0.22) * env * w;
   va += (v * 0.7 + 0.22) * env * w;
   ```

   Remove the `ez`/`edge` calculation and the line that mixes the indigo edge into `c` and `a`. Change `white` in `LINE` and the white core in `FRAG` from `vec3(1.3, 1.27, 1.35)` to `vec3(1.0, 0.97, 1.0)`.

   The current white rail and forks disappear into the floor at game scale. This puts a restrained, translucent violet volume behind them, with the existing veins giving it internal structure. Removing the separate edge avoids bringing back the violet smear. The lower white values should also reduce washout. These are starting values to verify in motion and at game camera.

2. **Tighten the running staff origin into a directed electrical contact.** In the staff-running loop, change `j < 4` to `j < 3`, and replace the `dir` and `B.line` lines with:

   ```ts
   const dir = norm(add(d, radial(hash(sd + 1) * 6.2832),
     0.35 + 0.45 * hash(sd + 2)));
   B.line(jag(A, add(A, dir, 0.12 + 0.16 * hash(sd + 4)),
     sd, 0.5, 0.05), W * 0.7, k * on);
   ```

   At launch, reduce the starburst from six branches to four (`c < 4`) and change its length from `0.5 + 0.9 * hash(sd + 3)` to `0.3 + 0.5 * hash(sd + 3)`. The close sheet currently has a conspicuous tangle at the staff. Shorter, forward-biased flashes should make the held origin feel connected to the rail without relying on a launch burst to make it interesting.

3. **Make the impact visibly spread from the contact over the goblin.** In the body-filament callback, keep the existing `th1`, `th2`, `h1`, and `h2` calculations, but replace construction of `pts` with:

   ```ts
   const pts: V3[] = [E];
   for (let i = 0; i <= 7; i++) {
     const s = i / 7, h = sd * 2.3 + i * 5.1;
     pts.push(onBody(
       th1 + (th2 - th1) * s,
       h1 + (h2 - h1) * s + (hash(h) - 0.5) * 0.12,
       0.03 + 0.06 * hash(h + 1),
     ));
   }
   if (j % 3 === 0) {
     const p = pts[pts.length - 1];
     pts.push([p[0], gy + 0.02, p[2]]);
   }
   B.line(pts, W * 0.75, k * ho);
   ```

   Remove the existing `B.line(pts, W, k * ho)` immediately after that block. This makes each flash originate at the impact and sends some paths down to the floor, giving the held hit a clearer electrical response than the small bright knot in the sheets. `BODY` is still a goblin-sized approximation, so other target shapes would need their own bounds for the crawl to fit.

### Critic, round 4

The game-camera sheet is the deciding view: the beam reads as a pale bundle of lines, while the concept reads as a bright, straight rail surrounded by distinct electrical strikes. I’d make these changes in [beam-lightning.ts](../../../game/packages/client/src/view3d/fx/beam-lightning.ts), in this order.

1. **Give the rail and bolts a dark violet surround with real opacity.** In `LINE`, keep the veined volume, but replace the core, sheath and glow compositing block—from `vec3 white` through the core addition—with:

   ```glsl
   vec3 white = vec3(1.0, 0.98, 1.0);
   vec3 lav = vec3(0.72, 0.62, 1.0);
   float rim = exp(-pow(cz / 1.55, 4.0)) * T.ends * uOnL;

   vec3 c = vol * (1.0 - rim);
   float a = va * (1.0 - rim);
   c += vec3(0.07, 0.035, 0.19) * rim * 0.65;
   a = max(a, rim * 0.65);
   c = mix(c, lav * 0.85, sheath * 0.8);
   a = max(a, sheath * 0.85);
   c = mix(c, white, core * min(1.0, flick * (1.0 + 0.15 * T.pulse)));
   a = max(a, core * 0.98);
   ```

   In `FRAG`, replace the `c` and `a` definitions with:

   ```glsl
   float rim = exp(-s * s * 0.45);
   vec3 c = vec3(0.07, 0.035, 0.19) * rim * 0.7;
   float a = rim * 0.7;
   c = mix(c, vec3(0.72, 0.62, 1.0) * 0.85, glow * 0.6);
   a = max(a, glow * 0.65);
   c = mix(c, vec3(1.0, 0.98, 1.0), core);
   a = max(a, core * 0.98);
   ```

   This addresses the largest issue in both sheets: white and lavender disappear into the sandstone. The surrounding dark detail makes the white line legible without widening the bright core. These are premultiplied outputs, so the dark surround covers some floor rather than simply adding violet light.

2. **Make the flashes break out of the parallel bundle.** In the main filament loop, change:

   ```ts
   const r = (0.18 + 0.28 * hash(sd + 4)) * (0.8 + 0.08 * n);
   ```

   Change the fork condition from `0.7` to `0.9`, its length from `0.35 + 0.45 * hash(sd + 10)` to `0.55 + 0.65 * hash(sd + 10)`, and its width from `W * 0.65` to `W * 0.8`. For floor strikes, change the beat call to:

   ```ts
   beats(t, 3.5 + 0.6 * n, 0.18, 11, 0.1, (sd, k) => {
   ```

   The running frames currently have many short, similarly aligned zigzags. Longer, more frequent forks and occasional visible grounding strikes would give the straight rail an unmistakable lightning silhouette at game scale. The existing beat system retains stationary flashes rather than making them wiggle.

3. **Make the sustained staff connection and body contact deliberate.** In `LINE`, replace `T.ends` for the core, sheath, glow and new rim with a lightning-specific end mask:

   ```glsl
   float railEnds = smoothstep(-0.04, 0.06, along)
                  * smoothstep(len + 0.12, len - 0.08, along);
   ```

   In the hit loop, replace the direct `pts.push(onBody(...))` construction with a short jagged transition from `E` to the first body point, then retain the body-following points. For example, before the loop:

   ```ts
   const first = onBody(th1, h1, 0.04);
   const pts: V3[] = jag(E, first, sd + 100, 0.22, 0.08);
   ```

   Then run the existing body-point loop from `i = 1`, and replace the straight floor append with:

   ```ts
   if (j % 3 === 0) {
     const p = pts[pts.length - 1];
     pts.push(...jag(p, [p[0], gy + 0.02, p[2]], sd + 200, 0.25, 0.1).slice(1));
   }
   ```

   The shared `T.ends` fades the rail in over the first 0.35 units, contributing to the loose-looking staff end. The sharper mask connects it during the hold. At the hit, the jagged transition and grounding path replace conspicuous straight spokes while preserving the arcs that travel over the goblin.

These are proposed values, not rendered results; I would judge the first change at view 14 before tuning brightness or increasing bolt density further.

### Critic, round 5

The new rail reads **violet rather than plainly magenta**, but at game-camera scale the straight colored band is still the dominant shape. The lightning needs a clearer white center, fewer competing strands, and a more legible connection to the struck body.

1. **Make the white rail the dominant center and narrow its dark outline.** In `LINE`, change `core`’s divisor from `0.42` to `0.65`, and `rim`’s from `2.3` to `1.7`. Set the rail colors and opacity to:

   ```glsl
   vec3 white = vec3(1.0, 0.99, 1.0), lav = vec3(0.78, 0.68, 1.0);
   c += vec3(0.10, 0.07, 0.28) * rim * 0.55; a = max(a, rim * 0.55);
   c = mix(c, vec3(0.42, 0.32, 0.78) * 0.75, sheath * 0.75);
   a = max(a, sheath * 0.78);
   ```

   Keep the existing white-core mix immediately after these lines. In the running frames, the rail currently reads as a broad purple stripe with a thin pale center. This gives it a crisp white center and a restrained blue-violet edge that still separates it from the sandstone, while preserving the existing 3D veined volume and pulse shape.

2. **Reduce the continuous tangle and give individual bolts more angular departures.** In the filament loop, change:

   ```ts
   const slots = 3 + n;
   ```

   Change the `beats` life from `0.14` to `0.10`, the radius to `(0.25 + 0.35 * hash(sd + 4)) * (0.8 + 0.08 * n)`, and `segs` to `Math.max(4, Math.round(l * 4))`. Change the twin-streak probability from `0.45 + 0.05 * n` to `0.2 + 0.03 * n`.

   At 0.2–1.2 seconds, many similarly bright, tightly packed lines merge into a braided sleeve. Fewer, more widely departing and longer-segmented bolts should expose the straight rail and make each flash read as a discrete electrical strike. The existing beat logic still keeps each bolt stationary while it fades.

3. **Make the hit spread visibly over the goblin instead of concentrating at the contact point.** In the hit block, change the body-loop count from `6 + n` to `9 + n`, the body-arc beat life from `0.12` to `0.16`, and the final body-line width from `W * 0.85` to `W * 0.65`. Change the grounding condition from `j % 3 === 0` to `j % 2 === 0`. In `LINE`, reduce the knot contribution from `0.45` to `0.25` and its alpha from `0.6` to `0.4`.

   At the held hit, the bright contact and nearby beam forks attract the eye more than the arcs on the target. More simultaneous, thinner body paths and more paths reaching the floor should make the goblin look electrically charged, without enlarging the hit into a circular stamp.

These are proposed starting values based on the stills and code; they need an in-motion check at the game camera, especially for bolt density and body-arc visibility.

### Critic, round 6

The strongest opportunity is to make the electrical geometry carry more of the image. At game-camera scale, the held effect reads mainly as a pale line surrounded by a few large, angular loops. These are my three recommended changes in [beam-lightning.ts](../../../game/packages/client/src/view3d/fx/beam-lightning.ts), ranked:

1. **Replace the regular bowed loops with finer, more branched bolts.** In the filament loop, change:

   ```ts
   const slots = 6 + n;
   ```

   Change the radial distance and sampling to:

   ```ts
   const r = (0.18 + 0.24 * hash(sd + 4)) * (0.8 + 0.08 * n);
   const segs = Math.max(6, Math.round(l * 9));
   ```

   Change the bow and angular variation to:

   ```ts
   const bow = r * Math.sin(Math.PI * s) * (mid ? 0.35 + 1.3 * hash(h) : 0);
   const ang = th + (mid ? (hash(h + 1) - 0.5) * 1.8 : 0);
   ```

   Keep the existing fork, but add a second, shorter fork on half the bolts, using a different point and seed:

   ```ts
   if (hash(sd + 12) < 0.5 && pts.length > 6) {
     const p = pts[2 + Math.floor(hash(sd + 13) * (pts.length - 4))];
     const dir = norm(add(d, radial(th - 1.0 - hash(sd + 14)), 1.6));
     B.line(jag(p, add(p, dir, 0.3 + 0.4 * hash(sd + 15)),
       sd + 90, 0.55, 0.06), W * 0.65, k * on * 0.75);
   }
   ```

   This should break up the conspicuous triangular cage visible at 0.2–1.2 s, leaving a straighter rail with irregular lightning defining its silhouette. The existing beat seeding still makes each bolt a stationary flash, not a moving rope.

2. **Make the held impact spread over the goblin instead of repeatedly radiating from one knot.** In the body-arc loop, replace the initial `jag(E, onBody(...))` and subsequent seven-point path with:

   ```ts
   const pts: V3[] = [];
   for (let i = 0; i <= 10; i++) {
     const s = i / 10, h = sd * 2.3 + i * 5.1;
     pts.push(onBody(
       th1 + (th2 - th1) * s + (hash(h + 2) - 0.5) * 0.18,
       h1 + (h2 - h1) * s + (hash(h) - 0.5) * 0.16,
       0.03 + 0.06 * hash(h + 1)
     ));
   }
   if (j % 3 === 0) pts.unshift(E);
   ```

   Keep the existing grounding block and `B.line` call. Change the loop count from `9 + n` to `12 + n` and the body-arc width from `W * 0.65` to `W * 0.55`.

   The 1.2 s hit currently concentrates attention at the contact point. These paths distribute more thin flashes across the body and down to the floor, while retaining some visible connection to the beam. The cylinder is still a goblin-sized approximation, so other target shapes will need separate handling later.

3. **Give the running staff end a persistent electric origin.** In the staff-crackle loop, change `j < 3` to `j < 5`; change `beats(t, 12, 0.09, 21 + j, 0.1, ...)` to `beats(t, 15, 0.12, 21 + j, 0.05, ...)`; and change the endpoint distance from `0.12 + 0.16 * hash(sd + 4)` to `0.20 + 0.22 * hash(sd + 4)`. Change its width from `W * 0.7` to `W * 0.8`.

   Also bring the host-drawn staff flare and sparks into range in `pal`:

   ```ts
   spH: [1.0, 0.98, 1.0], spC: [0.35, 0.22, 0.7],
   fl: [[0.10, 0.06, 0.30], [0.55, 0.42, 0.85],
        [0.85, 0.78, 1.0], [1.0, 0.98, 1.0], [0.40, 0.30, 0.75]],
   ```

   This should make the source read as a crackling electrical contact throughout the hold, rather than a small pale join after the launch burst. The lower palette values also reduce the chance of the shared flare washing out against the floor.

These are proposed starting values, not render-verified changes; I did not edit files.

### Judge after round 2

A. At game distance, its jagged twin streaks and stray forks read as lightning at a glance.  
B’s broader pink haze softens those forks and gives the straight beam more visual weight.

**No.** The biggest gap is contrast. A’s white core and pale forks merge against the light floor. A narrow band of deeper violet charged air would separate them and keep the beam thin.

### Judge after round 4

B. At game distance its forked bolts read as lightning at a glance. A’s most visible feature is a smooth, pale beam.  
B also keeps a straight staff-to-goblin core while the forks break away, matching the silhouette of concept 1.

**Presentable as a first pass? No.** The biggest gap is contrast. The core and forks are nearly the same pale value, so they merge against the light floor. Deeper violet around the white core would keep the individual bolts legible.

### Judge after round 6

**B is better.** At game distance its forked bolts read as lightning at a glance. A’s broad white glow swallows most of its electrical detail.  
B also carries the discharge down the goblin toward its feet, making the hit easier to see while the beam is held.

**No.** The biggest problem is the beam’s silhouette. Too many equally bright zigzags crowd the middle into a thick braid. The concept keeps a thin, straight white core visible between flashes.

## Three more rounds: hierarchy over quantity (r8 to r11)

The coordinator, on r7: "a pale tangle of equally thin, equally bright lavender scribbles with no clear core, and low
contrast on the sandstone. Go for hierarchy over quantity." So r8 rebuilt the look around a hero core (a steady white line
with a dark violet outline). One thick main bolt fired on each jittered strike beat, a few dim filaments and the hit arcs fired on the same beat,
and the core stood alone between strikes. Then three rounds of critic, build and a blind judge against r7.
The r7 file was kept at `(job tmp)/beam-lightning-r7.ts.txt` and r11 at `beam-lightning-r11.ts.txt`.

| Round | What the critic said, in a line | Built | Blind judge against r7 |
|---|---|---|---|
| r8 to r9 | A wider white core, a paler sheath; a longer main bolt with fewer kinks and a steady fork; a forked staff crackle; fewer, finer body arcs with one to the floor | All of it, whites kept at 1.2. In my own r8 passes I made the bolts' dark edge sit between core and halo and held the strike at full for 0.09 s | r7. "B has the clearer straight core, but by 1.2 s the forks barely register and the beam looks like a flat strip" |
| r10 | Two dim still-frame filaments always on (held 0.24 s, never moving); a thinner rim; still-frame crackle at the staff and on the body between strikes | All of it, with brighter, wider-bowed filaments and the rim kept at 1.7x (the 1.35x rim lost the outline) | r7. "A has a clearer white core, but at 0.2 s the long, flat stripe dominates and the few visible arcs do little to break it up" |
| r11 | The always-on filament longer and brighter with a fork, its afterimage weaker; a narrower main bolt; two strike filaments; a thinner core | All of it, whites at 1.1 | r7. "A has the cleaner, thinner silhouette, but at 0.2 s the straight lavender stripe dominates and the electric detail nearly disappears" |

The judge preferred r7 all three times and never said it was presentable. Its objection to r7 stayed the same: "the surrounding bolts carry nearly the same visual weight as the core. They merge into a wide zigzag lattice where the concept shows a fine white line with a few distinct forks." So the build went back to r7, as asked.

**What I take from it.** In stills the judge rewards the amount of lightning more than its hierarchy. Every version with a quiet core lost because some sampled frames fell between strikes. Every busy version lost "presentable" for being a tangle. A still sheet can't show the silence between strikes. The judge would need a motion strip, or the user's eye on the clip, to separate the two.

### Critic, round 8: the changed line

```text
This is a rebuild for hierarchy over quantity (the previous version was judged "a pale tangle of equally thin, equally bright lavender scribbles with no clear core"; "too many equally bright zigzags crowd the middle into a thick braid"). Now: the core is the hero, a steady bright white line with a dark violet outline, no flicker. On each strike (a jittered beat, about 7 a second at this rune count, 22% skipped, each at full strength for 0.09 s then a fast-dying afterimage) one main bolt, thick and white-hot with a dark violet edge, splits off the core and rejoins it, with one fork; 3+n/2 thin dim filaments; sometimes a floor bolt; the hit arcs fire on the same beat. Between strikes the core is alone (silence matters). Note the stills may fall between strikes. Keep the hierarchy; suggest how to make it read better within it.
```

1. **Make the rail read as a white core with a violet edge.** In `LINE`, change the core width and colors to:

   ```glsl
   float cw = uCore * 0.9 * (1.0 + 0.25 * T.pulse + 0.5 * T.bulge) + 0.008;
   float core = exp(-pow(cz / 0.72, 4.0)) * railEnds;
   float sheath = exp(-pow(cz / 0.95, 4.0)) * railEnds;
   float rim = exp(-pow(cz / 1.6, 4.0)) * railEnds;
   vec3 white = vec3(1.0, 0.98, 1.0), lav = vec3(0.72, 0.62, 1.0);
   ```

   Also change the sheath color in its `mix` to `vec3(0.65, 0.56, 0.9)` and the final core mix factor to `core`, without the pulse brightness multiplier. In `FRAG`, change the bolt core color to `vec3(1.0, 0.98, 1.0)` too.

   The running frames currently read as a purple stripe with a narrow light center, especially at game scale. This gives the steady white rail more of the existing width, retains a dark outline against the floor, and keeps pulses in the shape without making the core flicker or washing it out.

2. **Make the strike a recognizable branch off the rail.** In the main `beats` callback, replace the main bolt setup and fork condition with:

   ```ts
   const l = Math.min(len, 2.4 + 1.2 * hash(sd + 1));
   const s0 = hash(sd + 2) * Math.max(0, len - l);
   const th = hash(sd + 3) * 6.2832;
   const main = bend(s0, l, th, 0.48 + 0.18 * hash(sd + 4), sd, 4);
   B.line(main, W * 2.2, k * on);

   {
     const p = main[1 + Math.floor(hash(sd + 8) * (main.length - 3))];
     const dir = norm(add(d, radial(th + 0.6 + hash(sd + 9) * 1.2), 1.1));
     B.line(jag(p, add(p, dir, 0.45 + 0.5 * hash(sd + 10)),
       sd + 70, 0.5, 0.08), W * 0.9, k * on * 0.65);
   }
   ```

   Keep the existing dim filaments, strike timing and skip rate. The launch still shows a conspicuous coarse zigzag, while the running frames mostly read as a smooth rail. A longer, more clearly separated main branch with fewer kinks and one consistently subordinate fork should give a strike a readable silhouette without rebuilding the crowded braid. Using `k` directly also lets the afterimage fade promptly instead of being boosted back toward full strength.

3. **Give the running origin and the struck body distinct electrical responses.** In the strike’s staff crackle loop, change the count from `2` to `3`, the length from `0.18 + 0.2 * hash(q + 4)` to `0.24 + 0.22 * hash(q + 4)`, and its intensity from `k * on * 0.8` to `k * on * 0.7`. In `pal`, change `spH` to `[1.0, 0.98, 1.0]` and the fourth `fl` entry to `[1.0, 0.98, 1.0]`.

   For the body arcs, change the loop to `j < 2 + Math.ceil(n / 2)`, change their `B.line` width from `W * 1.0` to `W * 0.7`, and change the grounding condition from `j % 2 === 0` to `j === 0`. Keep their existing shared strike beat.

   The staff end currently looks like a small pale join in the held frames; a short forked crackle gives it a deliberate electrical origin. Fewer, finer body arcs with one clear ground path should make the hit read as current spreading over the goblin instead of a bright cluster at the contact point. These are proposed code changes; their appearance still needs an in-game check at both camera distances.

### Critic, round 10: the changed line

```text
This is a rebuild for hierarchy over quantity. The core is now a steady bright white line with a dark violet outline; on each strike (about 7 a second, 22% skipped, full for 0.09 s then a fast afterimage) one long main bolt with one fork splits off the core and rejoins it, with a few thin dim filaments, a floor bolt sometimes, and the hit arcs on the same beat; between strikes the core is alone. A blind reviewer preferred the previous busy version over this one: "B has the clearer straight core, but by 1.2 s the forks barely register and the beam looks like a flat strip", while the busy one's problem was "branches compete with the core ... the concept shows one bright, thin line you can trace from staff to goblin, with finer forks breaking away from it." Find the middle: keep the core the hero and keep the strikes, but make sure some lightning reads in every frame.
```

The biggest improvement is to keep a faint, changing electrical structure visible between the strong strikes. In the game-camera sheet, the rail holds its line well, but at 1.2 s it reads primarily as a pale, flat beam.

1. **Add a continuous, subordinate pair of still-frame filaments around the rail.** In `LightningParts.update`, immediately after `bend` and before the main `beats(...)` call, add:

   ```ts
   // Two opposed, still-frame filaments. Each frame persists for 0.24 s;
   // the previous one fades behind it rather than moving.
   const cycle = Math.floor(t / 0.24);
   const phase = (t / 0.24) - cycle;
   for (let age = 0; age <= 1; age++) {
     const frame = cycle - age;
     if (frame < 0) continue;
     const intensity = age === 0 ? 0.46 : 0.22 * (1 - phase);
     for (let side = 0; side < 2; side++) {
       const sd = 9000 + frame * 37 + side * 113;
       const length = Math.min(len, 1.8);
       const start = hash(sd + 1) * Math.max(0, len - length);
       const angle = hash(frame * 37 + 9002) * 6.2832 + side * Math.PI;
       B.line(
         bend(start, length, angle, 0.20, sd, 6),
         W * 0.8,
         intensity * on,
       );
     }
   }
   ```

   Keep the existing stronger, skipped strikes. This gives every held frame visible jagged electricity without filling the whole rail with equally bright branches. The opposed 3D paths also help the beam feel surrounded by charge; each path stays fixed until replaced, avoiding the rope-wiggle problem.

2. **Make the rail’s dark edge thinner and let the veined volume show closer to its white center.** In `LINE`, change:

   ```glsl
   float sheath = exp(-pow(cz / 0.85, 4.0)) * railEnds;
   float rim = exp(-pow(cz / 1.9, 4.0)) * railEnds;
   vec3 white = vec3(1.2, 1.17, 1.25), lav = vec3(0.72, 0.62, 1.0);
   ```

   to:

   ```glsl
   float sheath = exp(-pow(cz / 0.82, 4.0)) * railEnds;
   float rim = exp(-pow(cz / 1.35, 4.0)) * railEnds;
   vec3 white = vec3(1.0, 0.98, 1.0), lav = vec3(0.72, 0.62, 1.0);
   ```

   Leave `core` and the ray-marched vein field unchanged. The current broad, nearly opaque rim masks the volume directly beside the rail and makes the straight part look like a bordered strip. A narrower edge retains contrast against sandstone while giving the existing veined haze more room to read. Keeping white near 1 also reduces washout.

3. **Keep the staff and the struck body electrically active between the major strikes.** Replace the existing “staff between strikes” `beats(...)` block with this still-frame crackle, and add the body portion inside the existing `if (f.hit && f.hitOn > 0)` block, after `onBody` is defined:

   ```ts
   // At the staff, throughout the hold.
   const detailFrame = Math.floor(t / 0.18);
   for (let j = 0; j < 2; j++) {
     const sd = 12000 + detailFrame * 41 + j * 73;
     const dir = norm(add(d, radial(hash(sd + 1) * 6.2832), 0.55));
     B.line(jag(A, add(A, dir, 0.32), sd, 0.5, 0.05),
            W * 0.8, 0.55 * on);
   }
   ```

   ```ts
   // Inside the hit block, after onBody:
   for (let j = 0; j < 2; j++) {
     const sd = 14000 + detailFrame * 43 + j * 79;
     const th = base + (hash(sd + 1) - 0.5) * 2.4;
     const p = onBody(th, 0.45 + 0.75 * hash(sd + 2), 0.04);
     const q = onBody(th + 0.7, 0.35 + 0.6 * hash(sd + 3), 0.04);
     B.line(jag(E, p, sd, 0.22, 0.08), W * 0.7, 0.5 * ho);
     B.line(jag(p, q, sd + 7, 0.22, 0.08), W * 0.7, 0.5 * ho);
   }
   ```

   Retain the stronger launch burst and strike-synchronized grounding arcs. This makes the running origin feel connected to the staff and gives the held hit a body-spreading response even at 1.2 s, when the current skipped beat leaves little visible activity.

These are proposed starting values based on the code and supplied stills; the motion and game-camera legibility would need an in-game check.

### Critic, round 11: the changed line

```text
Hierarchy over quantity: a steady white core with a dark violet outline; strikes (one long main bolt with a fork, a few dim filaments, a floor bolt sometimes, the hit arcs) on a jittered beat about 7 a second, full for 0.09 s; under them two dim still-frame filaments always, re-struck every 0.24 s; the staff and the body carry dim still-frame arcs between strikes. A blind reviewer compared this with an earlier, busier version (many equally bright filaments) and again preferred the busier one: "A [this one] has a clearer white core, but at 0.2 s the long, flat stripe dominates and the few visible arcs do little to break it up", while the busier one's problem is "the forks compete with the core. So many similarly bright zigzags overlap that the shaft reads as a wide tangle. The concept keeps a thin white line visible between distinct forks." This is the last round: name the changes that land exactly between the two (thin white line always visible, distinct forks always present, never a tangle).
```

1. **Give the beam one persistent, legible fork between strikes.** In `beam-lightning.ts` (line 243), keep the two opposed still-frame filaments and their 0.24 s cycle, but change their length from `Math.min(len, 1.8)` to `Math.min(len, 2.4)`, radius from `0.32` to `0.42`, width from `W` to `W * 1.15`, and current-frame intensity from `0.62` to `0.72`. Reduce the previous-frame intensity from `0.25` to `0.12`. Save the first filament’s points and add one branch from its midpoint, using `jag` with length `0.35`, roughness `0.5`, step `0.08`, width `W * 0.65`, and intensity `kk * on * 0.65`.

   This addresses the flat stripe at 0.2 s: a distinct fork remains visible between the brighter strikes, while the weaker afterimage prevents four similarly bright lines from accumulating.

2. **Make the strike a clear accent, not a second wide shaft.** In the strike block, change the main bolt width from `W * 2.4` to `W * 1.7`, its fork width from `W * 1.1` to `W * 0.85`, and the dim-filament loop from `3 + Math.floor(n / 2)` to `2`. Keep the main bolt’s intensity, fork intensity, jittered beat, and 0.09 s hold unchanged.

   The main strike will still be brighter than the persistent fork, but it should leave more of the straight white rail visible. Two supporting filaments retain electrical texture without returning to the busier version’s wide tangle.

3. **Thin and de-saturate the continuous rail.** In `LINE`, change `cw` to `uCore * 0.72 * (1.0 + 0.15 * T.pulse + 0.3 * T.bulge) + 0.006`, and change `white` to `vec3(1.0, 0.98, 1.0)`. Keep the dark rim and the ray-marched veined volume.

   The running frames currently read first as a broad, pale lavender stripe. A narrower, near-one white core with the existing dark edge should remain readable against the sandstone while giving the forks visual room. These values are starting points to verify at the game camera; the supplied sheets are the current result, not a render of these changes.

### Judge after round 9 (r7 against r9)

**A.** At game distance, its branching lavender bolts read as lightning from launch through the held hit.  
B has the clearer straight core, but by 1.2 s the forks barely register and the beam looks like a flat strip.

**Presentable as a first pass? No.** A’s biggest problem is that the branches compete with the core. The concept shows one bright, thin line you can trace from staff to goblin, with finer forks breaking away from it. In A, the eye gets lost in a mesh of equally bright zigzags.

### Judge after round 10 (r7 against r10)

**B.** At game distance, its branching bolts read as lightning at a glance, and the straight path from staff to goblin still reads as a held beam.  
A has a clearer white core, but at 0.2 s the long, flat stripe dominates and the few visible arcs do little to break it up.

**Presentable as a first pass? No.** B’s biggest problem is that the forks compete with the core. So many similarly bright zigzags overlap that the shaft reads as a wide tangle. The concept keeps a thin white line visible between distinct forks.

### Judge after round 11 (r7 against r11)

**B is better.** At game distance, its branching bolts read as lightning from launch through the held hit.  
A has the cleaner, thinner silhouette, but at 0.2 s the straight lavender stripe dominates and the electric detail nearly disappears.

**Presentable as a first pass? No.** B’s biggest problem is that the surrounding bolts carry nearly the same visual weight as the core. They merge into a wide zigzag lattice where the concept shows a fine white line with a few distinct forks.
