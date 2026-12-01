# Codex on the Cold beam (Arcane + Cold, round combo-3), 2026-12-01

The user, on the combo-3 beams: "can you use codex to iterate with the agents until its presentable to me?" So the Cold beam (`game/packages/client/src/view3d/fx/beam-cold.ts`, recipe `arcane,arcane,cold,cold/force`) went through six Codex critic rounds before the user sees it. Each round rendered the same evidence (`fx-sheet`, five moments: 0.05 s launch, 0.2 and 0.6 s running, 1.2 s hit held, 1.7 s after release; close at view 9 and at the game camera, view 14) and sent it to a Codex critic (`gpt-6.1-terra`, text only) with the concept (`docs/reference/spell-concepts/beams/beam-cold-1.jpg`), Cold's card and the user's notes on the Fire beam. The critic suggests three ranked code changes and never grades. A fresh Codex (`gpt-6.2-astra`, no history) judged the round-0 sheets against the current ones as shuffled A/B, four times.

Round 0 was the first pass: a faceted ice rod drawn in the line shader as a cross-section of a round rod (a camera-facing strip), real 3D crystals (instanced bipyramids) growing on it, breaking off and shattering on the floor, a crown at the staff and a cluster at the hit, flakes, sinking mist, hit slivers and powder, a rime strip on the floor.

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 0 | The strip reads as a flat outlined bar: replace it with a six-sided 3D lance mesh; make the staff crown a compact forward collar; fewer, smaller rod crystals and a denser, darker hit cluster | The lance as a real hex-prism mesh (toon facets, frost veins, a back-face outline hull), the line keeping only the core light, pulses, vapour and hit frost; the staff collar; rod crystals 48 to 36 | Kept. I kept the launch overshoot (the brief asks the launch for a moment) and more rod crystals than asked (the concept's frost feathers) |
| 1 | Facets don't survive at the game camera: darker steel, less white overlay; hit crystals should accumulate while held instead of cycling; a bigger, visible staff collar | Steel/pale/white bands a little darker (not as dark as asked), the hit cluster growing once per hit, one crystal after another, held until the hit ends, then breaking and falling; collar larger | Kept |
| 2 | (after the judge's "solid ice rod, blunt tip, needs a thin bright core") Thinner, translucent lance with a view-aligned white core computed in the mesh shader; spread the hit crystals down the body; smaller staff collar | Lance radius 0.4 x body, glass alpha down, the core in the mesh shader; hit crystals spread lower. The back-face hull showed through the glass, so the outline moved to the line strip, just outside the rod's silhouette | Kept; the collar size I kept (it flip-flopped between rounds) |
| 3 | The core is faint, the outline competes: a wider core, lighter glass, a softer outline; a longer taper at the far end; spread the hit cluster over an ellipsoid below the contact, more and smaller crystals | All of it; outline at 0.7 instead of 0.6; staff collar a little larger, not splayed as far as asked; then a pale-cyan sheath round the rod of my own | Kept |
| 4 | (after the judge's "flat, needs a visible steel-blue side facet") Make one side reliably steel by a view-relative split, not by the light; a broader splayed crown; fewer hit slivers, larger hit crystals | The view-relative steel side (alpha 0.95); core narrower; crown and hit as asked, toned down. Then, from the judge's next verdict, a white ridge next to the steel side and the lance a little wider (0.58 x body, still well under the Arcane beam's body); the line's core and the vapour masked off the rod, since they washed the steel out | Kept |
| 5 | The bands are too fine at the game camera: fixed screen-space bands (steel, white ridge, pale cyan) with higher alpha, a much narrower core; a larger crown; fewer flakes, slivers and rod crystals | The fixed bands, alpha and core as asked; crown 0.36 + 0.1 (not 0.42); flakes cut by a third (not a half), rod crystals 28 (not 24) | Kept |

**Blind verdicts** (Codex `gpt-6.2-astra`, no history, A/B shuffled):

| Pair | Better | Presentable? | The judge's biggest problem |
|---|---|---|---|
| A = r2, B = r0 | A (current) | No | "the shaft during the hold still reads as a solid ice rod with a blunt tip at launch; the concept calls for a thin, bright core" |
| A = r0, B = r4 | B (current) | No | "the shaft's flatness: a white strip with ice chips along its edges; it needs a visible steel-blue side facet" |
| A = r6, B = r0 | A (current) | No | "the held shaft still reads as a flat silver strip; it needs a white ridge and a distinct steel-blue underside" |
| A = r8, B = r0 | A (current) | No | "at 0.6 to 1.2 s the shaft still reads like a polished blade held against the goblin; the frost breaking off its edges is too faint at game distance to make the held beam feel alive" |

So the judge picked the current build every time and never said yes. The loop stopped at its six-round limit. The plateau: the lance now has depth (steel underside, white ridge, cyan side, outline, a tapered tip, a staff collar, a growing frost cluster on the body), but at the game camera the held shaft is still a still, clean blade; the life along its edges (crystals forming and breaking off) is too small to carry it. The next step would be bigger frost growth on the shaft while it's held (crystals the critic kept shrinking), or frost creeping along the shaft from the staff.

**Where I disagreed with the critic.** It drifted darker and more opaque in round 1 (I took about half), shrank the rod crystals and flakes every round (the concept's frost feathers and glittering flakes are its identity, and the last judge asked for more edge frost, not less), cut the launch overshoot (the brief asks for a launch moment), and swung the staff crown between larger and smaller from round to round (I settled between).

## The change of approach (three more rounds)

The coordinator, on r8: "the held beam is a solid ice sword, an object held out at the goblin, not a beam of cold". Keep the release shatter, the hit cluster, the rime, the flakes and the sinking mist; change the shaft into a held beam of freezing cold (concept idea 1): a narrow pale-cyan beam with a white core, the air round it freezing, frost feathers growing out along it from the staff outward, breaking off and falling. First the advisor (`gpt-6.2-astra`) was asked for an approach. Then three critic rounds, each judged blind against r8.

**The advisor's approach** (built as n1): no volume (a few-pixel core doesn't need one), no rod. The light is the camera-facing strip: a white core (0.045 u wide at half maximum) in a pale-cyan falloff (0.11 u), rounded at both ends. The ice is only the instanced crystals: forked feathers (a blade and two branches) on fixed roots along the beam. A frost front creeps out from the staff and each root grows, holds, sheds and regrows. The deep steel goes on the feathers' shadow facets, never as a continuous stroke ("even on one side, it would restore the blade silhouette"). Deleted: the lance mesh, its hull, the outline and the rod's breakup in the line shader, and the old rod-crystal timing.

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| n1 | The shaft reads as a faint flat white streak: add a translucent 3D sheath cylinder (alpha 0.10 to 0.16, steel at its silhouette), darker and stronger cyan; finer, slower feathers; a smaller staff crown | The sheath in the line shader instead of a mesh (a faint rim of the same values, so it can't become an object again), the darker and stronger cyan; feathers made only a little finer (the last judge had asked for more frost, not less); crown smaller | Lost to r8 (see below) |
| n2 | (after the judge's "the core fades into the paving; the blunt tip reads as a tube") A thin, antialiased translucent steel edge outside the cyan; taper the far end to a point; denser roots and an earlier frost front | All three: an edge at alpha 0.5, the taper, roots every 0.45 u. The front at 16 u/s, not the 25 asked, so it still visibly creeps | Lost to r8 |
| n3 | (after the judge's "the core fades into the paving; the rod carries the icy contrast along the cast") A wider, surer steel edge (alpha 0.75, at least two pixels), a wider core and cyan; feathers held longer and a little thicker; a bigger crown | All of it, except that the pause between a feather shedding and regrowing stays longer than a shed blade's fall (0.55 to 0.65 s; the critic's 0.25 would have cut falling blades off) | **Kept: the judge picked it over r8** |

**Blind verdicts against r8:**

| Pair | Better | Presentable? | The judge's words |
|---|---|---|---|
| A = r8, B = n2 | A (r8) | No | "At game distance its steel-blue edge keeps the pale core clear against the sandstone. B's core fades into the paving. A's tapered tip reads as an ice lance from launch. B's blunt tip reads as a tube until the shards appear." |
| A = n3, B = r8 | B (r8) | No | "A's core fades into the paving. Its frost reads most clearly at the goblin, while B carries that icy contrast along the cast." On r8: "it reads as a flat, outlined blade" |
| A = r8, B = n4 | **B (n4)** | No | "At game distance, its jagged pale-blue crystals break the beam's outline and make the held cast read as ice. A has a crisper white core and steel-blue edge, but the long, smooth shaft reads like a metal blade." Biggest problem: "Between crystals it still looks like a flat strip. Carrying a lit top facet and a darker side facet through those spans would give the narrow lance visible depth." |

So the beam of freezing cold (n4) beat the ice rod (r8) in the last verdict, still without a yes. The loop stopped at its three extra rounds. The judge's last wish (facets carried through the spans between the crystals) would bring back an ice object, the one thing the art lead ruled out. Its prompt's wording ("a frost lance", from the concept's own caption) may be pulling it that way. On the launch frame, the tapered tip and the staff crown together read a little like a hilt and a blade; that's worth a look.

**Where I disagreed.** In n1 the critic asked for a mesh sheath; I drew it in the line shader, so nothing solid comes back. It kept asking for finer and fewer feathers while the judges asked for more frost along the shaft, so I cut less. In n3 its short pause would have cut falling blades off mid-air, so I kept the pause longer than the fall. In n2 I slowed its frost front (25 u/s) to 16 u/s so the creep from the staff still shows.

## The prompts and answers

### Critic prompt, round 0 (rounds 1 to 5 reuse it, with the lance paragraph updated and a closing note on the judge's latest verdict, quoted below)

```text
Do not generate images. Do not edit files. Answer in text only.

You are critiquing a spell visual effect in a 3D top-down co-op wizard game (chunky toon style, pale sandstone floor, Three.js).

THE SPELL: Arcane's beam carrying Cold: a freezing beam. The caster holds a straight beam from the staff tip to whatever it hits (here a goblin); it chills what it holds, and a frozen body shatters. The design rule (the user's): when Arcane's beam carries a second element, that element dominates the look: "arcane+fire is a fire beam, not an arcane beam infused with fire". Arcane gives only the shape (a straight held line from the staff to what it hits, its timing, travelling pulses, a bulge at the staff). So this must read as a COLD / FROST beam.

THE IMAGES:
1. The close sheet (view 9): five moments of one cast: t=0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release (the beam has ended).
2. The game-camera sheet (view 14): the same five moments at the camera players actually see.
3. The concept sheet: it came back in the wrong style (a realistic wizard on other paving); read it for ideas only. The chosen direction is idea 1 (top-left panel): a frost lance, a narrow pale-cyan beam with a white core, frost crystals forming along its edges and breaking off to fall as glittering flakes, cold mist sinking from it to the floor; plus idea 2's rime line left on the paving under the beam.

WHAT IS BUILT (code: game/packages/client/src/view3d/fx/beam-cold.ts; the shared contract is game/packages/client/src/view3d/fx/beam-core.ts; you may read both):
- The line shader draws a narrow faceted ice rod on a camera-facing strip, read as a cross-section of a round rod (facets, frost veins marched through its depth, a white core, a dark steel edge, a ragged vapour round it). After release the rod breaks away piece by piece.
- Real 3D crystals (an instanced bipyramid mesh, toon shaded): crystals grow out of the rod leaning forward like frost feathers, hold, break off, tumble and shatter on the floor; a crown at the staff tip that bursts open at launch; a cluster over the body that's hit.
- Particles: snowflakes falling and settling, cold mist sinking, ice slivers and snow powder at the hit, a burst of slivers and powder at the launch.
- Rime on the floor under the beam (a ground strip), melting unevenly after.

THE USER'S NOTES on the Fire version of this beam (they apply to every element): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." So: no flat stretched band (the beam must read as a volume in 3D); no strings of small sprites dressing the beam (particles only for real secondary motion); the staff end must look good while the beam runs, not only at launch; launch and hit must be inspired (the hit answers what was hit, spreading over the body, never a stamp; the launch has a moment); widths near the Arcane beam's (Fire was "a bit too wide"); on pale sandstone, values far above 1 wash to white: keep colour near 1 with real alpha and a dark edge or dark detail so it reads on the pale floor.

COLD'S CARD (the element's look, from docs/systems/spell-look.md):
- Palette: white and pale cyan to a deep steel blue (ramp #ffffff -> #163e7a), a dark steel line for contrast. Lights pale ice blue.
- Material: thin glassy serrated ice with toon facets; snow powder; a ragged mist veil that SINKS (never rises: rising is Steam); a grey-blue rime film with white veins.
- Motion: still and crisp; flakes settle; frozen things don't move.
- Residue: rime held about 1.1 s then melting unevenly; settling flakes.
- Open complaint on other Cold effects: they read "a little flat and white".

THE ASK: Name the three changes that would most improve it, ranked, each as an exact code change in game/packages/client/src/view3d/fx/beam-cold.ts (what to change, to what values) and what it fixes in the image. Don't score it.
```

### Critic prompt, round 2: the added note

```text
A blind judge's verdict on this version: "No. The biggest problem is the shaft during the hold. It still reads as a solid ice rod with a blunt tip at launch. The concept calls for a thin, bright core that stays visible as frost forms and breaks off along its edges." Address this first.
```

### Critic prompt, round 3: the added note

```text
Now: the lance is thinner (radius 0.4 x the body width), translucent glass with a thin white core computed in the mesh shader across the view, and a dark steel outline drawn by the line strip just outside the rod silhouette (the back-face hull is gone). An earlier blind judge said: "The biggest problem is the shaft during the hold. It still reads as a solid ice rod with a blunt tip at launch. The concept calls for a thin, bright core that stays visible as frost forms and breaks off along its edges." Judge whether that is fixed, then give your three changes.
```

### Critic prompt, round 4: the added note

```text
Now: the lance is a thin translucent six-sided ice mesh (radius 0.46 x the body width) with a thin white core computed across the view in its shader, its shadowed facets nearly opaque steel blue, a dark steel outline drawn by the line strip just outside its silhouette, and a faint pale-cyan sheath. The latest blind judge said: "No. The biggest problem is the shaft's flatness. Between the staff and the goblin, it reads as a white strip with ice chips along its edges. It needs a visible steel-blue side facet to give the lance depth against the sandstone." Judge whether that is fixed, then give your three changes, the first addressing whatever most stops this being presentable as a first pass.
```

### Critic prompt, round 5: the added note

```text
Now: the lance is a six-sided ice mesh (radius 0.58 x the body width) banded across the view: a steel-blue underside, a white ridge along the lit side, pale cyan beyond, a thin white core line, a dark steel outline just outside it; vapour and a faint cyan sheath only outside the rod. The latest blind judge said: "At the game camera, the held shaft still reads as a flat silver strip against the sandstone. The impact and ground rime sell the cold, but the shaft itself needs a white ridge and a distinct steel-blue underside to give it depth." Judge whether that is fixed, then give your three changes, the first addressing whatever most stops this being presentable as a first pass.
```

### Critic answer, round 0

```text
1. **Replace the camera-facing ice rod with a six-sided 3D lance.** The current rod reads as a flat, outlined strip in both running views; its white fill also loses the internal facets against the floor.

   In `ColdParts`, add a six-sided `THREE.CylinderGeometry(1, 1, 1, 6, 48, false)` mesh, orient its Y axis from `f.a` to `f.b`, and scale it to `(0.075, f.len, 0.075)` at the beam midpoint. Use a faceted shader with face bands `vec3(0.13, 0.27, 0.43)`, `vec3(0.32, 0.62, 0.80)`, and `vec3(0.78, 0.94, 1.0)`; put a narrow white highlight on the lit face and clamp the final RGB to `1.0`. Retain the travelling pulse as a brightness increase of at most `0.18`, and scale the radius at the staff by `1.4` for the bulge. Remove the `rod` contribution from `LINE`, retaining only its vapour and hit haze; carry the existing `segId`/`brk` breakup into the mesh shader using axial position.

   This gives the beam actual depth and distinct steel-blue faces while keeping it narrow. The values are starting points to verify at the game camera; they have not been rendered here.

2. **Make the running staff crown a compact ice socket.** At `0.2–1.2 s`, the beam appears to start as a blunt bar beside the staff; the launch burst does not establish a clear, sustained source.

   In the staff branch of `place()`, change the root offset from `0.02` to `0.04`, the radial offset from `0.04` to `0.07`, the axis weights from `0.75` radial / `0.65` forward to `0.45` radial / `0.9` forward, and the length from `(0.26 + 0.1 * hash(...))` to `(0.20 + 0.08 * hash(...))`. Increase `N_STAFF` from `8` to `10`. In the staff growth expression, reduce the launch overshoot from `0.9` to `0.6`, retaining its current decay.

   The crystals will form a tighter, forward-facing collar around the lance during the hold, with a brief opening at launch rather than a persistent wide star.

3. **Reduce the detached ice clutter and make the impact cluster denser and darker.** At `0.6–1.2 s`, large scattered shards compete with the lance, while the actual hit is largely a pale patch around the goblin.

   Change `N_ROD` from `48` to `24` and the rod crystal length expression from `(0.16 + 0.26 * hash(i, c, 6) * hash(i, c, 7) + 0.08 * hash(i, c, 8))` to `(0.10 + 0.14 * hash(i, c, 6) * hash(i, c, 7) + 0.04 * hash(i, c, 8))`. Change `N_HIT` from `14` to `22`; in its `place()` branch, change the root radius to `0.12 + 0.24 * hash(i, c, 14)` and length to `(0.22 + 0.22 * hash(i, c, 16))`. In `CRYSTAL_FRAG`, change the middle band to `vec3(0.30, 0.58, 0.78)` and the Fresnel mix from `0.5` to `0.25`.

   This concentrates the strongest crystal shape at the contact and leaves the lance legible at game scale. The shared `BeamFrame` supplies a hit point, not the goblin’s body geometry, so these changes can suggest a cluster around the contact but cannot make frost conform to the whole body.
```

### Critic answer, round 1

```text
1. **Make the lance’s facets visible at game-camera scale.** In `LANCE_FRAG`, strengthen the steel face and reduce the white overlay; in `LINE`, narrow and soften the light laid over the mesh:

   ```glsl
   // LANCE_FRAG
   vec3 white = vec3(0.78, 0.91, 0.98);
   vec3 pale  = vec3(0.27, 0.55, 0.75);
   vec3 steel = vec3(0.07, 0.19, 0.33);
   // ...
   c = mix(c, white, vein * 0.45);
   c = mix(c, line, edge * 0.75);
   float a = clamp(0.88 + 0.08 * edge + 0.05 * vein, 0.0, 0.96);

   // LINE
   float core = clamp(T.core * 0.8, 0.0, 1.0)
     * (1.0 - smoothstep(0.0, 0.05, uAfter));
   float surge = T.pulseCloud * 0.35;
   vec4 rod = vec4(
     vec3(0.80, 0.94, 1.0) * core * 0.28
       + vec3(0.25, 0.55, 0.85) * surge * 0.35,
     core * 0.14 + surge * 0.10
   );
   ```

   The running beam currently reads as a soft, nearly white stripe, especially in the game-camera sheet. These changes keep the existing six-sided volume and width, but give its faces and dark edge a better chance of surviving against the sandstone.

2. **Make the held impact accumulate as a compact ice growth.** In `crystalsUpdate`, let hit crystals remain attached while the hit is held, and grow them from the start of that hit instead of waiting for their individual cycle births:

   ```ts
   const tb = staff ? 0.02 * (i - N_ROD) / N_STAFF
     : rod ? c * P - off
     : this.hitT0 + 0.012 * (i - N_ROD - N_STAFF);

   let tBreak = Math.min(
     staff || (!rod && !staff) ? Infinity : tb + 0.48 * P,
     this.endAge + (rod ? 0.05 + 0.35 * hash(i, c, 20) : 0.02),
   );
   if (!rod && !staff) tBreak = Math.min(tBreak, this.hitEnd);
   ```

   For hit crystals, also use a stable cycle: change the `c` expression to `const c = staff || (!rod && !staff) ? 0 : Math.floor((age + off) / P);`. In the hit branch of `place`, change the root radius from `0.12 + 0.24 * hash(i, c, 14)` to `0.08 + 0.18 * hash(i, c, 14)` and the size from `(0.24 + 0.24 * hash(i, c, 16))` to `(0.30 + 0.20 * hash(i, c, 16))`.

   At 0.6–1.2 seconds the image reads more as spray around the goblin than ice taking hold of it. A stable, tighter cluster gives the hold a clearer freezing progression. It remains an approximation around `f.b`: the shared contract does not expose the body’s surface, so it cannot truly conform to the goblin.

3. **Give the running staff end a visible, dimensional ice collar.** In the staff branch of `place`, replace the staff crystal placement and scale with:

   ```ts
   this.p.copy(f.a)
     .addScaledVector(this.dir, 0.03)
     .addScaledVector(this.tmp, 0.09);
   this.ax.copy(this.tmp).multiplyScalar(0.65)
     .addScaledVector(this.dir, 0.75).normalize();
   this.s.setScalar((0.30 + 0.10 * hash(i, 0, 10)) * sz * size);
   ```

   Change `N_STAFF = 10` to `N_STAFF = 12`, and in `LANCE_VERT` change the bulge multiplier from `0.5` to `0.7`. The existing launch overshoot remains, but settles into a more legible faceted crown instead of the almost featureless join visible during the held cast. This concentrates the extra width at the staff rather than widening the whole beam.

These are proposed values, not verified renders; the hit placement in particular should be checked against moving targets at the game camera.
```

### Critic answer, round 2

```text
1. **Make the held shaft read as a bright frost beam, with ice at its edges.** In [beam-cold.ts](C:/Users/mvikj/Code/magicka-toy/.claude/worktrees/fx-combo-sprays/game/packages/client/src/view3d/fx/beam-cold.ts), reduce the lance radius assignment from `uBody * 0.5` to `uBody * 0.32`, and reduce the hull’s added thickness from `0.012` to `0.006`. In `LANCE_FRAG`, reduce the face alpha from `0.82 + 0.12 * edge + 0.08 * vein` to `0.28 + 0.22 * edge + 0.12 * vein`, capped at `0.65`.

   Add a view-aligned white core to that same **3D mesh’s** fragment shader: project each fragment’s offset from the rod axis onto `normalize(cross(viewDirection, beamAxis))`, and use `1.0 - smoothstep(uR * 0.12, uR * 0.28, abs(projectedOffset))` as its mask. Mix toward `vec3(0.95, 1.0, 1.0)` with that mask, raise alpha to at least `0.9 * mask`, and fade the mask out over `uAfter = 0.0–0.05`. Keep the existing line shader’s pulses visible through the more transparent shaft.

   The 0.2–1.2 s frames currently show a broad, solid blue bar; this gives the eye a continuous narrow core while retaining faceted, darker ice as volume around it. The 0.05 s tip also becomes less blunt. The core and pulse visibility need a game-camera check because the layers are transparent and ordered separately.

2. **Spread the hit’s ice down the target instead of concentrating it at the beam endpoint.** In the hit branch of `place()`, change the radial root offset from `0.08 + 0.18 * hash(...)` to `0.12 + 0.32 * hash(...)`, and change the downward offset from `0.25 * hash(...)` to `0.65 * hash(...)`. Reduce hit crystal size from `0.3 + 0.2 * hash(...)` to `0.20 + 0.15 * hash(...)`, and increase `N_HIT` from `22` to `30`.

   At 0.6 and 1.2 s the hit reads mostly as a bright burst at one point. Smaller crystals distributed farther down and around the goblin should make the held target feel progressively frozen while leaving its silhouette legible. This is still an approximate spread around the hit point, so check it against differently sized targets.

3. **Give the staff a compact, sustained ice collar.** In the staff branch of `place()`, move the crystal roots from `0.09` to `0.06` off the axis, change their direction weights from radial `0.65` / forward `0.75` to radial `0.45` / forward `0.9`, and reduce their size from `0.3 + 0.1 * hash(...)` to `0.18 + 0.06 * hash(...)`. In `crystalsUpdate()`, retain the launch expansion but change its multiplier from `0.9` to `1.4` and its decay from `0.1` to `0.07` seconds.

   This preserves a quick opening at launch, then leaves a smaller forward-pointing crown framing the beam throughout the hold. It should make the staff connection deliberate at game-camera scale without adding a string of decorative particles.

These are proposed values, not verified changes; the images show the current version.
```

### Critic answer, round 3

```text
The earlier criticism is **partly fixed**. The shaft is narrower, and a white line is visible during the hold. But in both views it still reads mainly as an outlined, solid ice sliver: the core is faint at game scale, and the early leading end looks cut off. The crystals and falling debris say “cold” more strongly than the shaft itself.

Ranked changes in `game/packages/client/src/view3d/fx/beam-cold.ts`:

1. **Make the core the dominant continuous line, with the ice as its translucent edge.** In `LANCE_FRAG`, change the base alpha from `0.55 + 0.3 * edge + 0.12 * vein` to `0.30 + 0.25 * edge + 0.08 * vein`, keeping the `0.8` cap. Widen the core’s `smoothstep` from `uR * 0.1, uR * 0.24` to `uR * 0.18, uR * 0.38`, and set its alpha floor to `0.98 * core`. In `LINE`, reduce the outline’s `0.85` opacity factors to `0.6`. This should preserve the narrow 3D ice silhouette while making the white frost lance visible at the game camera; the current dark outline competes with the light core.

2. **Give the growing front and the held staff end a clearer shape.** In both `LANCE_VERT` and the matching `lsR` calculation in `LINE`, change the end taper from `smoothstep(len + 0.02, len - 0.32, along)` to `smoothstep(len, len - 0.55, along)`. In `place`, increase the staff crystals’ length from `0.22 + 0.08 * hash(i, 0, 10)` to `0.30 + 0.10 * hash(i, 0, 10)`, and change their axis weights from `0.55` radial / `0.85` forward to `0.75` radial / `0.65` forward. This makes the advancing lance end less blunt and leaves a readable, faceted frost crown at the staff throughout the hold, rather than relying on the launch burst.

3. **Spread the hit crystals farther down and around the target.** In the hit branch of `place`, replace the radial placement and subsequent random downward shift with an ellipsoid centred slightly below `f.b`:

   ```ts
   this.p.copy(f.b).add(new THREE.Vector3(
     this.tmp.x * 0.32,
     this.tmp.y * 0.48 - 0.28,
     this.tmp.z * 0.32,
   ));
   this.p.y = Math.max(this.p.y, this.heightAt(this.p.x, this.p.z) + 0.25);
   ```

   Change `N_HIT` from `28` to `36`, and reduce hit crystal length from `0.22 + 0.16 * hash(i, c, 16)` to `0.16 + 0.12 * hash(i, c, 16)`. The held hit currently concentrates into a bright splash at the contact point; more, smaller crystals distributed vertically should read more like frost taking over the goblin. This remains an approximation around `f.b`, not body-surface attachment.
```

### Critic answer, round 4

```text
**The shaft is not fixed in the supplied views.** At 0.2–1.2 seconds it still reads mainly as a pale, outlined strip; I can’t pick out a sustained steel-blue side facet at either camera scale. The code has a real rod and dark facet shading, but the images don’t show that depth reliably. I’d make these changes in [beam-cold.ts](C:/Users/mvikj/Code/magicka-toy/.claude/worktrees/fx-combo-sprays/game/packages/client/src/view3d/fx/beam-cold.ts), then check another game-camera capture.

1. **Make one side facet reliably visible.** In `LANCE_FRAG`, replace the light-only choice of `c` with a view-relative facet split, while retaining the existing vein and edge calculations:

   ```glsl
   vec3 off = vW - (uA + uDir * dot(vW - uA, uDir));
   vec3 sd = normalize(cross(v, uDir));
   float sideCoord = dot(off, sd) / uR;
   vec3 c = sideCoord < -0.15 ? steel : d > 0.85 ? white : pale;
   ```

   Remove the later duplicate declarations of `off` and `sd`. Set the steel facet’s alpha to `0.95`, and narrow the mesh core’s `smoothstep` from `0.1, 0.26` to `0.05, 0.16`. In `LINE`, reduce the added core alpha from `core * 0.2` to `core * 0.08`. This reserves a readable blue side beside the white core instead of relying on the light direction to happen to reveal one. It should be checked while aiming in several directions, since the visible split is camera-relative.

2. **Give the running staff end a clearer icy shape.** In `place`, for the staff crystals, change their radial root offset from `0.09` to `0.13`, their axis mix from `0.65` radial / `0.75` forward to `0.9` radial / `0.55` forward, and their size from `(0.26 + 0.08 * hash(i, 0, 10))` to `(0.32 + 0.10 * hash(i, 0, 10))`. The current steady-state origin is a small pale knot against the caster. A broader, splayed crown should make the lance look anchored to the staff after the launch burst settles, without widening the shaft itself.

3. **Make the held frost read on the goblin, and reduce the debris competing with it.** In the hit branch of `place`, expand the ellipsoid offsets from `0.32 / 0.48 / 0.32` to `0.40 / 0.58 / 0.40`, and change the crystal size from `(0.16 + 0.12 * hash(i, c, 16))` to `(0.22 + 0.14 * hash(i, c, 16))`. Reduce `RATE.hitGlint` from `26 + 5 * n` to `12 + 3 * n`. At 0.6–1.2 seconds the scattered chips are more legible than the frost taking the body; this should shift attention to the held target. The ellipsoid remains an approximation, so its fit needs checking on differently sized targets.
```

### Critic answer, round 5

```text
The judge’s concern is **not fully fixed**. In the close sheet I can see a dark blue edge and a lighter ridge, but at the game camera the held shaft still mostly reads as a thin silver strip. The faceted construction is there; the bands are too fine and too easily flattened by the white core to reliably communicate ice at play scale.

I would make these three changes in [beam-cold.ts](C:/Users/mvikj/Code/magicka-toy/.claude/worktrees/fx-combo-sprays/game/packages/client/src/view3d/fx/beam-cold.ts), in this order:

1. **Make the shaft’s steel and cyan facets survive at game scale.** In `LANCE_FRAG`, replace the lighting-dependent band selection with:
   ```glsl
   bool shade = sideC < -0.18;
   bool ridge = sideC >= -0.18 && sideC < 0.22;
   vec3 c = shade ? steel : ridge ? white : pale;
   ```
   Change the facet alpha expression to:
   ```glsl
   float a = clamp((shade ? 0.95 : ridge ? 0.95 : 0.85)
                   + 0.08 * edge + 0.04 * vein, 0.0, 0.98);
   ```
   Narrow the mesh core by changing its `smoothstep` limits from `uR * 0.06, uR * 0.18` to `uR * 0.03, uR * 0.09`. This gives the steel side, white ridge and cyan side dependable screen-space widths, instead of letting the lighting test turn much of the rod steel or white. It addresses the biggest obstacle to a presentable first pass: the beam itself does not yet read clearly as a frost lance.

2. **Give the running beam a recognizable staff attachment.** In the staff branch of `place`, change the crown root offset from `0.11` to `0.08`, and its size from `(0.3 + 0.1 * hash(i, 0, 10))` to `(0.42 + 0.12 * hash(i, 0, 10))`. Keep the existing launch overshoot. The current running connection is a small, busy pale knot; a tighter-rooted, larger faceted crown should make it read as ice growing out from the staff while preserving the launch moment.

3. **Reduce the late-cast clutter so the hit and falling ice have distinct shapes.** Change `RATE.flake` from `36 + 8 * n` to `18 + 4 * n`, and `RATE.hitGlint` from `12 + 3 * n` to `8 + 2 * n`. Change `N_ROD` from `36` to `24`. At 1.2–1.7 seconds, scattered bright fragments compete with the lance and body cluster; fewer flakes and rod crystals should leave clearer, more deliberate secondary motion and a stronger silhouette around the struck goblin.

These are proposed values, not verified renders. The first change especially should be checked at several aim directions, because its facet bands are deliberately defined relative to the camera.
```

### Judge prompt (the same each time)

```text
Do not generate images. Do not edit files. Answer in text only.

You are judging two versions of a spell visual effect in a 3D top-down co-op wizard game (chunky toon style, pale sandstone floor).

THE SPELL: Arcane's beam carrying Cold: a freezing beam. The caster holds a straight beam from the staff tip to whatever it hits (here a goblin); it chills what it holds, and a frozen body shatters. The design rule: when Arcane's beam carries a second element, that element dominates the look ("arcane+fire is a fire beam, not an arcane beam infused with fire"); Arcane gives only the shape (a straight held line, its timing, travelling pulses, a bulge at the staff). So this must read as a cold / frost beam.

THE IMAGES:
- A-close and A-game: version A. The close sheet (view 9) and the game-camera sheet (view 14, the camera players see), each five moments of one cast: t=0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release (the beam has ended).
- B-close and B-game: version B, the same five moments and cameras.
- The concept sheet: it came back in the wrong style (a realistic wizard); read it for ideas only. The chosen direction is its top-left panel: a frost lance, a narrow pale-cyan beam with a white core, frost crystals forming along its edges and breaking off to fall as glittering flakes, cold mist sinking from it to the floor; plus a rime line left on the paving under the beam.

COLD'S CARD (the element's look): white and pale cyan to a deep steel blue, a dark steel line for contrast; thin glassy serrated ice with toon facets; snow powder; a ragged mist that sinks (never rises); a grey-blue rime film with white veins; still and crisp; flakes settle; rime melts unevenly.

THE ART DIRECTOR'S NOTES on an earlier Fire version of this beam (they apply to every element): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." So: no flat stretched band (the beam must read as a volume in 3D); no strings of small sprites dressing the beam; the staff end must look good while the beam runs; launch and hit must be inspired (the hit answers what was hit, spreading over the body, never a stamp; the launch has a moment); widths near a thin beam's (Fire was "a bit too wide"); on pale sandstone, keep colour near 1 with real alpha and a dark edge so it reads.

THE ASK: Which is better, A or B, and why (two lines)? Then: is the better one presentable to the game's art director as a first pass, judged against the concept and the notes: yes or no, and if no, the single biggest problem.
```

### Judge answer (A = r2, B = r0)

```text
A is better. Its steel-blue shading gives the shaft more depth than B’s flat white strip, especially at the game camera.  
A’s finer serrations also keep the lance slender. B’s larger teeth make it look like a saw blade.

**No.** The biggest problem is the shaft during the hold. It still reads as a solid ice rod with a blunt tip at launch. The concept calls for a thin, bright core that stays visible as frost forms and breaks off along its edges.
```

### Judge answer (A = r0, B = r4)

```text
B is better. Its tapered launch and narrower shaft come closer to the frost lance.  
At game distance, B’s pale-blue shards break up the silhouette while the straight beam stays easy to follow.

**No.** The biggest problem is the shaft’s flatness. Between the staff and the goblin, it reads as a white strip with ice chips along its edges. It needs a visible steel-blue side facet to give the lance depth against the sandstone.
```

### Judge answer (A = r6, B = r0)

```text
A is better. Its tapered launch and compact ice cluster at the staff give the cast a clearer start.  
During the hold, A’s finer serrations keep the lance narrow. B’s broad white shaft and chunky teeth make it look like a saw blade.

**Presentable as a first pass? No.** At the game camera, A’s held shaft still reads as a flat silver strip against the sandstone. The impact and ground rime sell the cold, but the shaft itself needs a white ridge and a distinct steel-blue underside to give it depth.
```

### Judge answer (A = r8, B = r0)

```text
A is better. At game distance, its steel-blue lower edge gives the white core depth, and the taper makes the launch read as a frost lance.  
The crystal cluster at the staff gives the held beam a clear origin. B’s broader white strip and larger, scattered shards make its silhouette harder to read.

**Presentable as a first pass? No.** At 0.6–1.2 s, A’s shaft still reads like a polished blade held against the goblin. The frost breaking off its edges is too faint at game distance to make the held beam feel alive.
```

### The change of approach

### Advisor prompt

```text
Do not generate images. Do not edit files. Answer in text only.

You are advising on a change of approach (not tweaks) for a spell visual effect in a 3D top-down co-op wizard game (chunky toon style, pale sandstone floor, Three.js, WebGL2, GLSL3 ShaderMaterials, premultiplied alpha, effects drawn after the scene with its depth texture).

THE SPELL: Arcane's beam carrying Cold: a freezing beam held from the staff tip to what it hits (here a goblin). The rule: the carried element dominates the look; Arcane gives only the shape (a straight held line, travelling pulses, a bulge at the staff).

THE IMAGES: (1) the current build, close camera (view 9), five moments: 0.05 s launch, 0.2 and 0.6 s running, 1.2 s hit held, 1.7 s after release; (2) the same at the game camera (view 14); (3) the concept sheet (wrong style, read for ideas only; the chosen direction is its top-left panel, idea 1).

THE PROBLEM: the held shaft is a solid six-sided ice rod mesh (steel-blue underside, white ridge, cyan side, outline). A blind judge and the art lead both say it reads as a solid ice sword, an object held out at the goblin, not a beam of cold. Keep what works: the release shatter, the hit cluster of instanced crystals growing over the body, the rime on the floor, the flakes and the sinking mist.

THE NEW DIRECTION (from the art lead): the shaft must not be a solid rod mesh. A held beam of freezing cold, per idea 1: a narrow pale-cyan beam with a bright white core, the air round it freezing. Frost feathers and crystals visibly grow out along its edges while it's held, creeping from the staff outward, break off and fall glittering, and cold mist sinks off it to the floor. It's energy freezing the air, with ice forming on it, not a piece of ice. Either a ray-marched volume (the Fire beam does this: game/packages/client/src/view3d/fx/beam-fire.ts, FireVolume, a box's back faces placed along the beam, marched in the beam's frame, stopping at the scene depth) or the camera-facing line shader plus the existing crystal instances are acceptable.

THE CONSTRAINTS: on pale sandstone, colours far above 1 wash to white; keep colour near 1 with real alpha and a dark steel edge or dark detail so it reads. Widths near a thin beam's (the Fire beam was "a bit too wide"). No strings of small sprites dressing the beam. The staff end must look good while it runs; the launch has a moment; the hit spreads over the body. Cold's card: white and pale cyan to deep steel blue (#ffffff -> #163e7a), a dark steel line; thin glassy serrated ice with toon facets; snow powder; a ragged mist that SINKS; still and crisp; flakes settle.

THE CODE: game/packages/client/src/view3d/fx/beam-cold.ts (the current build: LINE shader, LANCE mesh, ColdParts with crystals, particles, rime), game/packages/client/src/view3d/fx/beam-core.ts (the contract), game/packages/client/src/view3d/fx/beam-fire.ts (the volume example). You may read them.

THE ASK: propose the approach for the new shaft: what layers draw it (volume vs strip vs instanced crystals, and their order), how each reads at the game camera (where the beam is only a few pixels wide), how the frost crawl from the staff outward works over time (driven by what), how it keeps a dark edge on pale stone without becoming an object again, and the main risks. Concrete enough to build in one pass (key formulas, widths in world units, colours, alphas), but not a full shader. Then name what to delete from the current file.
```

### Advisor answer

```text
**Use the existing camera-facing `BeamStrip` for the light and the existing crystal instances for the ice.** In view 14, the long steel underside and the pointed end are still legible after most of the frost detail disappears. That gives the current shaft its sword silhouette. For idea 1, the continuous shape should be a hairline of light. The sharp silhouettes should appear only where air has frozen into feathers. A Fire-style volume would spend samples resolving a core only a few pixels wide. Cold already gets its depth from crystals turning in space and mist falling away from the axis.

### Draw order and game-camera read

| Order | Layer | First-pass specification |
|---|---|---|
| −1, then 2 | Floor rime, then sinking mist | Keep the existing passes. The gap between the elevated thread and the frost on the paving is especially valuable at view 14. Let the existing mist fall through that gap. |
| 3 | One strip from `f.a` to `f.b` | Composite a white core over a pale-cyan falloff. Start with **0.045 u core full width** and **0.11 u cyan full width**, both measured at half maximum. For either profile use `exp2(-4 * across² / width²)`. Use linear RGB `(0.97, 1, 1)` at peak alpha `0.94` for the core and `(0.30, 0.76, 0.95)` at `0.52` for the cyan. Return premultiplied layers using source-over. The view-14 target is roughly one bright pixel with cyan visible beside it. |
| 4 | Frost feathers, staff crown, body ice and hit powder | Use the existing instanced crystal draw. Along the shaft, form sparse, asymmetric groups of two or three forward-leaning blades sharing a root. Give the primary blade **0.18–0.28 u** length and **0.045–0.07 u** maximum thickness, with shorter branches opening at different angles. At view 14 each group should read as one forked nick. Leave clear spans of thread between groups. |
| 5 | Flakes and glints | Keep the existing settling flakes, launch slivers and hit glints. Let the rotating shard facets provide the glitter during shedding. |

**Put the steel on the ice.** Give the shadow-facing facet of each feather a deep steel colour (`#163e7a` sRGB, about `(0.008, 0.048, 0.195)` linear) at alpha `0.8–0.9`. Give the adjoining facet pale cyan and the narrow turning facet white. That dark-to-light junction gives each growth a readable edge against sandstone. Between growths, let the cyan’s real alpha supply the colour contrast. A continuous dark stroke, even on only one side, would restore the blade silhouette.

### Motion from launch to release

- **Launch and staff.** Use `f.len` directly for the light. The host already includes launch growth in that length. Keep the existing crown opening and sliver burst at 0.05 s. While held, widen the cyan by `1 + 0.65 * T.bulge` and the core by `1 + 0.25 * T.bulge`. Carry that light all the way to the centre of the crown with a short rounded cap at `along = 0`. The shared `T.ends` fades in over the first 0.35 u and would leave the source weak if applied unmodified. Keep the distal cap short and round too.
- **Frost crawl.** Assign roots fixed distances `s` in world units from the staff, spaced about `0.8–1.2 u` apart with seeded jitter and varied radial directions. A root becomes eligible when `s < f.len` and `f.age >= 0.06 + s / 9`. That puts the frost front about **1.3 u out at 0.2 s** and **4.9 u out at 0.6 s**, behind an already-connected ray. Start a local growth clock when the root first becomes eligible. Extend its primary blade from the root over `0.14 s` with `smoothstep`, then open the side branches about `0.05 s` later. Hold for a seeded `0.25–0.55 s`, shed, and regrow after a staggered pause. Fixed distances keep existing roots from sliding down the shaft when the goblin moves. If reach shortens past a grown root, shed it from its last visible pose.
- **Pulses and contact.** Use the existing `T.pulse` to raise cyan peak alpha from `0.52` to `0.72` and widen its profile by up to 20%. The eye should see light travelling *through* stationary frost. Keep growth on its own slower clock. Let `f.hitOn` start the existing body cluster as soon as the ray lands, independently of the frost crawl. Preserve its staggered spread over the goblin.
- **Release.** Extinguish the strip within about `0.05 s`. Snapshot the visible feathers at their current size and orientation, then use the existing staggered break, tumble and floor shatter. The 1.7 s frame should retain broken ice along the former path, the hit cluster coming apart, and rime below. This preserves the release beat even though the continuous shaft has vanished.

**Main risks at view 14** are a flickering subpixel core and feathers merging into a saw blade. For the first, use `fwidth(across)` to filter the core to roughly one render pixel when needed. For the second, preserve gaps and give individual forks enough lateral reach to clear the cyan. Judge both at the game camera. At 0.2 s there should already be a clear staff-to-hit connection with frost concentrated near the caster. At 1.2 s the thread should still be traceable between the grown feathers. The widths above are starting values for that check.

### Delete from `beam-cold.ts`

- Remove `LANCE_VERT`, `LANCE_FRAG`, `lance`, `hull`, `LU`, the six-sided `CylinderGeometry`, `HU`, both lance materials, and their constructor, update and disposal code. Remove the direct `HASH` and `NOISE` imports used by those shaders.
- Replace the current `LINE` body. Delete the `lsR` silhouette reconstruction, `segId` / `whole` breakup mask, `ol` outline, rod-light composition and the mask that cuts the sheath away from the rod interior. Keep `LINE_HEAD` for the shared pulse and bulge.
- Replace the `N_ROD` placement and timing branches in `place()` and `crystalsUpdate()`. Those currently choose a fraction of the **current** length and a random cycle offset. The shaft feathers need stable root distances and front-triggered births. Retain `crystalGeometry()`, the instanced batch, the staff and hit branches, the falling-shard machinery, rime and particle passes.
```

### Critic prompt, round n1 (n2 and n3 reuse it with the closing note quoted below)

```text
Do not generate images. Do not edit files. Answer in text only.

You are critiquing a spell visual effect in a 3D top-down co-op wizard game (chunky toon style, pale sandstone floor, Three.js).

THE SPELL: Arcane's beam carrying Cold: a freezing beam. The caster holds a straight beam from the staff tip to whatever it hits (here a goblin); it chills what it holds, and a frozen body shatters. The design rule (the user's): when Arcane's beam carries a second element, that element dominates the look: "arcane+fire is a fire beam, not an arcane beam infused with fire". Arcane gives only the shape (a straight held line from the staff to what it hits, its timing, travelling pulses, a bulge at the staff). So this must read as a COLD / FROST beam.

THE IMAGES:
1. The close sheet (view 9): five moments of one cast: t=0.05 s the launch, 0.2 and 0.6 s running, 1.2 s the hit held, 1.7 s after release (the beam has ended).
2. The game-camera sheet (view 14): the same five moments at the camera players actually see.
3. The concept sheet: it came back in the wrong style (a realistic wizard on other paving); read it for ideas only. The chosen direction is idea 1 (top-left panel): a frost lance, a narrow pale-cyan beam with a white core, frost crystals forming along its edges and breaking off to fall as glittering flakes, cold mist sinking from it to the floor; plus idea 2's rime line left on the paving under the beam.

WHAT IS BUILT (code: game/packages/client/src/view3d/fx/beam-cold.ts; the shared contract is game/packages/client/src/view3d/fx/beam-core.ts; you may read both). This is a change of approach: the previous build's shaft was a solid six-sided ice rod mesh, and the art lead and a blind judge said it read as "a solid ice sword, an object held out at the goblin, not a beam of cold". The new direction: a held beam of freezing cold, energy freezing the air with ice forming on it, not a piece of ice.
- The line shader (a camera-facing strip) draws a hairline white core (0.045 u wide at half maximum) in a narrow pale-cyan falloff (0.15 u), rounded at both ends, the pulses brightening the cyan, a faint ragged freezing haze, frost at the hit. It goes out within 0.05 s of release.
- Frost feathers: real 3D crystals (instanced toon-shaded bipyramids, white top facet, pale cyan, deep steel shadow facet) in groups of a forward-leaning blade and two side branches, on fixed roots every ~0.55 u along the beam. The frost front creeps out from the staff at 9 u/s; each root grows its feather (0.14 s, branches 0.05 s later), holds, sheds it (it tumbles and shatters on the floor), pauses, regrows. On release every feather breaks and falls.
- Kept from before: a crystal crown at the staff (bursts open at launch), a crystal cluster growing over the body that's hit, flakes falling and settling, cold mist sinking, slivers and powder at the hit and the launch, rime on the floor melting after.

THE USER'S NOTES on the Fire version of this beam (they apply to every element): "the small flames you added just look bad. start point of flame looks bad in steady state, beam still looks like a flat stretched texture." So: no flat stretched band (the beam must read as a volume in 3D); no strings of small sprites dressing the beam (particles only for real secondary motion); the staff end must look good while the beam runs, not only at launch; launch and hit must be inspired (the hit answers what was hit, spreading over the body, never a stamp; the launch has a moment); widths near the Arcane beam's (Fire was "a bit too wide"); on pale sandstone, values far above 1 wash to white: keep colour near 1 with real alpha and a dark edge or dark detail so it reads on the pale floor.

COLD'S CARD (the element's look, from docs/systems/spell-look.md):
- Palette: white and pale cyan to a deep steel blue (ramp #ffffff -> #163e7a), a dark steel line for contrast. Lights pale ice blue.
- Material: thin glassy serrated ice with toon facets; snow powder; a ragged mist veil that SINKS (never rises: rising is Steam); a grey-blue rime film with white veins.
- Motion: still and crisp; flakes settle; frozen things don't move.
- Residue: rime held about 1.1 s then melting unevenly; settling flakes.
- Open complaint on other Cold effects: they read "a little flat and white".

THE ASK: Name the three changes that would most improve it, ranked, each as an exact code change in game/packages/client/src/view3d/fx/beam-cold.ts (what to change, to what values) and what it fixes in the image. Don't score it.
```

### Critic prompt, round n2: the added note

```text
Since that description: a faint sheath of frozen air (alpha 0.10 to 0.16, darker steel at its rim, 0.075 u radius) was added round the core in the line shader, the cyan darkened and strengthened, the feathers made a little finer, the staff crown smaller. A blind judge, comparing this against the old solid-rod build, preferred the old rod: "At game distance its steel-blue edge keeps the pale core clear against the sandstone. This build's core fades into the paving. The rod's tapered tip reads as an ice lance from launch; this build's blunt tip reads as a tube until the shards appear." Fix those readability problems WITHOUT going back to a solid ice object (that is ruled out by the art lead): the beam must stay light and frozen air with ice growing on it.
```

### Critic prompt, round n3: the added note

```text
Since that description: the far end now tapers to a point, a thin translucent steel edge (alpha 0.5) frames the cyan just outside it, the feather roots are closer (every 0.45 u) and the frost front creeps out at 16 u/s. A blind judge still preferred the old solid-rod build over this one: "At game distance its steel-blue lower edge keeps the pale core visible against the sandstone, and the faceted ice at the staff gives the launch a crisp silhouette. This build's core fades into the paving. Its frost reads most clearly at the goblin, while the rod carries that icy contrast along the cast." This is the last round: name the changes that would most make the beam READ at the game camera (view 14) against pale sandstone, as light and frozen air with ice growing on it. A solid ice object is ruled out by the art lead.
```

### Critic answer, round n1

```text
1. **Give the shaft a narrow 3D cold sheath and a darker edge.** At the game camera, the running beam reads mostly as a faint, flat white streak; its cyan nearly disappears against the paving.

   In `ColdParts`, add a translucent, open-ended `THREE.CylinderGeometry(0.075, 0.075, 1, 12, 1, true)`, aligned from `f.a` to `f.b` and scaled to `f.len`. Use a view-dependent shader: steel blue `vec3(0.09, 0.24, 0.40)` at the silhouette, pale cyan `vec3(0.42, 0.78, 0.92)` toward the center, with alpha `0.16` at the silhouette and `0.10` at the center, multiplied by `f.on`. Set `depthWrite: false` and render both sides. Keep the existing white line as the core. In `LINE`, change `vec3(0.2, 0.62, 0.92)` to `vec3(0.16, 0.48, 0.72)` and cyan’s `mix(0.52, 0.72, T.pulse)` to `mix(0.68, 0.88, T.pulse)`.

   The transparent cylinder supplies an actual depth-bearing silhouette while keeping the luminous core narrow. The darker cyan gives the line contrast without relying on overbright white.

2. **Make the attached frost finer and less continuously busy.** At 0.6–1.2 seconds the large, scattered blades compete with the shaft; after release, the accumulated fragments dominate the whole cast area.

   In `place()`, change the feather’s `L0` range from `0.38 + 0.2 * hash(...)` to `0.22 + 0.12 * hash(...)`, and `th0` from `0.1 + 0.04 * hash(...)` to `0.055 + 0.025 * hash(...)`. In `rootOf()`, change the base spacing from `0.55 + j * 0.55` to `0.65 + j * 0.65`, the hold from `0.4 + 0.4 * hash(...)` to `0.7 + 0.3 * hash(...)`, and the pause from `0.5 + 0.2 * hash(...)` to `0.75 + 0.25 * hash(...)`.

   This keeps the real faceted crystals and their shedding, but makes them read as frost growing on a held beam. The longer hold and pause also reduce the number of large falling pieces competing at release.

3. **Tighten the sustained staff crown and give it a darker base.** The launch has a recognizable burst, but the running staff end still looks like a large white shard stuck across the caster. It should frame the beam’s origin without becoming its largest crystal.

   In the staff branch of `place()`, change the crown scale from `(0.36 + 0.1 * hash(i, 0, 10))` to `(0.22 + 0.07 * hash(i, 0, 10))`, and change its root offset from `0.08` to `0.055`. Preserve the existing launch overshoot. In `CRYSTAL_FRAG`, change the middle facet from `vec3(0.34, 0.64, 0.88)` to `vec3(0.22, 0.48, 0.68)` and the bright facet from `vec3(0.95, 1.02, 1.08)` to `vec3(0.92, 0.98, 1.0)`.

   The crown will still burst open at launch, then settle into a compact, legible ice collar. The darker facet also helps the body’s hit crystals remain distinct from white mist.
```

### Critic answer, round n2

```text
The strongest changes are to give the light a visible steel-blue boundary, taper its advancing end, and let the existing 3D frost establish its shape earlier. The two sheets show the version before the latest sheath adjustment, so the exact values below are starting values to verify at game camera distance.

1. **Make the steel edge strong enough to frame the core.** In [beam-cold.ts](C:/Users/mvikj/Code/magicka-toy/.claude/worktrees/fx-combo-sprays/game/packages/client/src/view3d/fx/beam-cold.ts), replace the `shell`, `rimS`, `aS` and `S` calculations in `LINE` with a thin, antialiased edge outside the cyan center:

   ```glsl
   float r = abs(across);
   float edge = smoothstep(0.040, 0.055, r)
              * (1.0 - smoothstep(0.075, 0.075 + max(0.012, px), r))
              * live;
   float aS = 0.65 * edge;
   vec4 S = vec4(vec3(0.09, 0.24, 0.40) * aS, aS);
   Y = S + Y * (1.0 - S.a);
   ```

   Remove the existing `Y = Y + S * ...` line. Keep the white core and cyan falloff. This places a narrow translucent steel detail *over* the falloff, where it can actually survive against the sandstone, instead of relying on the current low-alpha rim behind the cyan. It targets the nearly lost shaft in the game-camera sheet without filling it with opaque ice.

2. **Taper the light at the advancing tip from the first frame.** In `LINE`, after `float px = fwidth(across);`, add:

   ```glsl
   float tip = mix(1.0, 0.12, smoothstep(max(0.0, len - 0.65), len, along));
   ```

   Multiply `wc` and `wy` by `tip`, and use `abs(across) / max(tip, 0.12)` for `r` in the edge calculation above. Multiply `core`, `cyan`, and `edge` by `1.0 - smoothstep(len, len + max(px, 0.01), along)`.

   This gives the launch frame a pointed frost-lance silhouette before the feathers arrive. It remains a tapered light and air effect; the taper does not add a solid mesh. The hit crystals and frost cloud can still cover the point once it reaches a body.

3. **Bring the 3D frost feathers into the first readable moments.** In `rootOf`, change the root spacing and arrival time:

   ```ts
   const s = 0.42 + j * 0.42 + (hash(j, 0, 40) - 0.5) * 0.18;
   // Keep hold and pause as they are.
   return { s, tE: 0.025 + s / 25, hold, P: 0.19 + hold + pause };
   ```

   Change `N_ROOTS` from `20` to `28`, and change the feather growth duration in `crystalsUpdate` from `0.14` to `0.10`. Keep the branch delay at `0.05` and the existing sizes.

   The first root begins around 0.04 seconds instead of roughly 0.13 seconds. By the running frames, more of the line has real, faceted geometry catching light around its axis, helping counter the flat-strip impression while preserving gaps of frozen air between crystals. The falling feathers remain secondary motion, not a string of sprites.
```

### Critic answer, round n3

```text
The game-camera sheet’s main problem is that the **line between the staff and goblin is too close in value to the floor**. The later steel edge should help, but at the current width it can still collapse into a fraction of a pixel. The sheets predate that change, so these are targeted recommendations rather than verified results.

1. **Give the light a wider, reliably visible steel-blue rim.** In `LINE`, change `wc` from `0.045` to `0.065`, `wy` from `0.15` to `0.18`, and replace the `edgeS` and `aS` calculations with:

   ```glsl
   float inner = 0.050 * sR;
   float outer = max(0.105 * sR, inner + 2.0 * px);
   float edgeS = smoothstep(inner, inner + max(0.015, px), rr)
               * (1.0 - smoothstep(outer, outer + max(0.015, px), rr))
               * live * cut;
   float aS = 0.75 * edgeS;
   ```

   Keep the existing steel color and white core. This puts a visible dark boundary alongside the cyan over the whole cast, so the light has contrast against the sandstone without making the center opaque ice. The `px` minimum protects the edge at game distance; the existing taper and release timing remain in effect.

2. **Make the attached frost carry contrast along the cast for longer.** In `rootOf`, change `hold` to `1.3 + 0.3 * hash(j, 0, 41)` and `pause` to `0.25 + 0.1 * hash(j, 0, 42)`. In `place`, change the primary feather dimensions to:

   ```ts
   const L0 = (0.36 + 0.14 * hash(j, c, 4)) * sz * size;
   const th0 = (0.10 + 0.03 * hash(j, c, 5)) * sz * size;
   ```

   The current long pauses leave much of the shaft with only the faint line, especially after the first shed. Longer holds and slightly thicker, individually separated facets give the beam intermittent steel-blue depth along its length. They still grow, break and fall; they do not form a continuous rod. Check the shorter pause against the falling-blade lifecycle: the current code stores one broken instance per crystal, so a regrowing feather may cut its previous falling blade short.

3. **Strengthen the steady staff crown.** In the staff branch of `place`, change:

   ```ts
   this.p.copy(f.a).addScaledVector(this.dir, 0.03).addScaledVector(this.tmp, 0.08);
   this.s.setScalar((0.38 + 0.10 * hash(i, 0, 10)) * sz * size);
   ```

   The existing launch overshoot remains, but the settled crown will keep a clearer faceted silhouette around the origin while the beam is held. That gives the line a legible starting point at view 14, answering the judge’s observation about the old build without bringing back its solid shaft.
```

### Judge answer (A = r8, B = n2)

```text
**A.** At game distance its steel-blue edge keeps the pale core clear against the sandstone. B’s core fades into the paving.  
A’s tapered tip reads as an ice lance from launch. B’s blunt tip reads as a tube until the shards appear.

**No.** The biggest problem is A’s shaft during the hold. Its long, nearly parallel edges make it look like a flat blade. The shards at the goblin sell the cold, but the beam itself still needs visible facets that give it depth.
```

### Judge answer (A = n3, B = r8)

```text
B is better. At game distance its steel-blue lower edge keeps the pale core visible against the sandstone, and the faceted ice at the staff gives the launch a crisp silhouette.  
A’s core fades into the paving. Its frost reads most clearly at the goblin, while B carries that icy contrast along the cast.

**Presentable as a first pass? No.** B’s biggest problem is the held beam. At 0.6 and 1.2 seconds, the white center and dark edge run nearly parallel for most of its length. It reads as a flat, outlined blade and misses the concept’s sense of a frost lance with depth.
```

### Judge answer (A = r8, B = n4)

```text
**B is better.** At game distance, its jagged pale-blue crystals break the beam’s outline and make the held cast read as ice.  
A has a crisper white core and steel-blue edge, but the long, smooth shaft reads like a metal blade.

**No.** B’s biggest problem is the shaft itself. Between crystals it still looks like a flat strip. Carrying a lit top facet and a darker side facet through those spans would give the narrow lance visible depth.
```
