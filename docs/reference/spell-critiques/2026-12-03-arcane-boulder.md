# The Arcane boulder, round combo-19 phase 1 (2026-12-03)

Recipe `earth,arcane/force` (also `earth,arcane,arcane/force` and `earth,arcane,arcane,arcane,arcane/force`): Earth's missile carrying Arcane. Under rule set C the carried element sets the look and the carrier gives the shape: an orb of compressed arcane magic, not a rock with purple on it ([second element dominates](../../decisions/design/2026-12-01-second-element-dominates.md)). File `game/packages/client/src/view3d/fx/missile-arcane.ts` (class `ArcaneBoulder`, registered with `EarthFx.carry(EL.arcane, …)` in `view3d/spells3d.ts`; the hook is `fx/missile-look.ts`). The structure knob is `3d.missile.arcane.mode` (0, 1, 2). Built the same way as [the Fireball](2026-12-02-fireball.md) and [the Frost boulder](2026-12-03-frost-boulder.md), to the [missile speed and splash rule](../../decisions/design/2026-12-03-missile-speed-and-splash.md) (25 u/s, three splash rings).

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop): Codex (`gpt-6.2-astra`, text only, the frames attached) for the phase-1 judge of the three candidates and the final check, a fresh Claude subagent (Sonnet) for each round's judge.

## The concept and the motion line

The pick (Claude's, the user: "Seems ok. I don't know if the runes will read at speed"): [`missile-arcane-1.jpg`](../spell-concepts/missiles/missile-arcane-1.jpg), panel 1: a white-hot orb in magenta tendrils; maybe panel 2's afterimage rings; the bottom row's burst (compressed magic thrown out in curling blades and rune arcs). The runes leave the flight: they orbit the charge (slow enough to read) and some are flung out in the blast.

Motion line: the orb flies dead straight and fast, tendrils whipping back off it and left where it passed; on landing the shell breaks with a flash and the magic bursts out fast, slowing under drag, washing on the way the orb flew, fading before anything stops; a soft magenta sheen marks how far the Expose zone reached.

## The user's words

- 2D era, on Earth + Arcane (a stone in a pulsing arcane shell, motes on orbit, a sparkle trail, a flash, rings, sparks and a rune burned on the floor): "Arcane is good." ([spray-vfx](../../explorations/2026-11-10-spray-vfx.md))
- Arcane's casts: the burst "doesn't look so good, a rapid movement that suddenly stops just looks off... It should just be a bursty explosion of magic, like something compressed burst" (arcane-6); "I want more of a bursty feeling, like a tank of compressed magic exploded" (arcane-4); the ring: "I want to try out a less organic and more discrete magical shockwave" (arcane-1). Card: `docs/systems/spell-look.md` ## Arcane.
- On missiles (every boulder): "the ball should be faster and the tail should get longer. Maybe the shape of the ball squishes a bit too to convey motion. I think there should be some AOE at the end, probably scaled by the elements added"; "tail should be an emergent property of the movement rather than baked in"; "with real movement speed, the tail has to be significantly longer"; "enough awe at 5 runes. I recommend an explosion at the landing"; Fireball kept: "Good tail, I really like the directionality of the explosion"; Frost: the burst "drawn under" the goblins should obscure them more; the rings are rules, one blast with "some visual that can illustrate the outer border", "not necessarily sharp"; "It's hard to tell since all these clips are at a very short travel distance".
- General: "what works in motion is very different than what works in a still image"; not "a very obvious cluster of opaque sprites".
- On this missile, mid-round (after round 4, relayed by the coordinator; highest priority): "Arcane explosion should look less like gas." Checklist item 7 came from it.

## The spec

- **Job:** a fast arcane projectile you can dodge: who threw it, where it's going, and how far its burst reaches (what it Exposes).
- **Silhouette:** a magenta orb with a white-hot core and a dark violet rim, a long tail of tendrils as wide as the orb where it leaves it, tapering, dead straight.
- **Leading element:** Earth's missile gives the shape (a ball the sim rock's size, straight and fast); Arcane gives all of the material. No stone.
- **Movement:** 25 u/s straight; squashed as it leaves the charge, drawn out in flight, flattened for the instant it strikes; the tail emerges from where the orb passed (noise or pieces fixed in the world). The burst: everything thrown out under drag (`d = D (1 - e^-ka) / (1 - e^-kT)`) and gone before it would stop.
- **Colour:** Arcane's card: magenta to white-hot (`#ffffff` → `#4a1450`), a dark violet rim line; saturated, covering magenta (added light washes to pale pink). Lights violet-magenta (`0xd050ff`, `0xff50f0`), kept low so they don't wash the floor.
- **Timing:** charge (the orb gathering, streaks drawn in, runes orbiting and tightening), flight, impact (flash and pop 0.15 s), the burst (0.3–0.8 s), the sheen gone by 0.85 s.
- **Size from the sim:** the blast over `MissileRec.rings` (sim `effects.ts` `splashRings`): the full hit round the end, 0.4 of the hit and Expose over the reduced ring, Expose alone out to the outer ring, the outer two centred 0.3 of their radius on along the flight. Arcane's status is Expose (`hit.ts`: `b.expose`), which no 3D body status draws yet.
- **Runes:** 2 a small orb, a 3.8 u tail, a modest burst; 5 a big orb, a 6.5 u tail, a burst out to 3–5 u, a small jolt.
- **Not:** a rock with purple on it; a pink blur; runes on the flying orb; a ring racing out and halting; a round stamp on the floor.

**The checklist** (pass/fail per version):

1. Reads as ARCANE MAGIC first (an orb of compressed magenta magic, white-hot core), not a rock or a pink blur, at view 14 and 26.
2. The tail is emergent, long, orb-wide and tapering; dead straight and fast.
3. The landing is a burst of compressed magic: fast out, slowing and fading before it would stop, with directionality.
4. One blast over the sim's zones, dense on the end, thinning, a readable soft outer border; goblins in it look hit.
5. More runes look like an upgrade; five gives awe.
6. Material, not objects; reads on pale sand (saturated magenta, dark violet rim), not washed to pale pink.
7. (Added after round 4, from the user's note.) The burst does not look like gas: a discrete shell or circle, shards, rings and sparks. At five runes it is the brightest and biggest thing on screen for about 0.15 s. Its rings and wall last to about 0.6 s, and any residue is faint and gone by about 1.5 s.

## The candidates

All three share the hook, the sizes (the orb at 0.95 of the sim rock's radius; the tail `(2.0 + 0.9 n)` u, cut to the distance flown), the squash and stretch, sparks thrown out under drag to the outer ring on the hit, the floor's sheen over the outer ring (faint and broken inside, a soft brighter band about the ring's edge, laid out behind a front in about a fifth of a second, gone by 0.85 s), a burst where a charged orb goes through a body, a violet light riding with the orb and a flash on the hit, and the charge: streaks drawn in spiralling to the orb and 2 + n runes orbiting it, tightening as it fills.

- **Mode 0, all ray-marched plasma:** one volume per orb (the Fireball's gas comet structure in Arcane): the head an ellipsoid, the tail as wide as it where it leaves it and tapering, its density torn by ridged noise (thin bright tendrils, not a soft cloud) fixed in the world, so the tail hangs where the orb passed; a white-hot core glow. The blast: a shell of compressed magic thrown out under drag (thick at first, thinning, gone by 0.45 s) round a cloud of the released magic, both torn into blades that curl as they go (ridged noise in polar coordinates twisted with the radius), settling low and washed on along the line; a thin low sheet racing out to the outer ring.
- **Mode 1, orb with ribbons and afterimage rings:** a drawn orb (a camera-facing ball: white-hot centre, magenta body with ridged swirls turning, a dark violet rim line) trailing 4 + n ribbon tendrils laid along the path behind it, whipping (a wave travelling back along each), tapering, a soft glow body, and upright afterimage rings left every 1.2 u of the path, widening and going out in 0.22 s (the concept's panel 2). The blast: a flash and pop, 5 + 2n curling crescent blades flung out over the reduced ring, 8 + 2n soft clouds, 2 + n runes spun out.
- **Mode 2, orb shedding a comet of sparks:** the same drawn orb shedding `150 + 40 n` sparks and motes a second off its surface, keeping a tenth of its speed and flung out under drag, and a bright wake line along the path. The blast: discrete magic rings on the floor stepping out (the impact ring, the reduced, the outer, 0.06 s apart, each flashing wide and thinning, with a fainter afterimage just inside it; the nova's discrete shockwave), clouds and sparks.

Before judging, after a first look: everything washed to pale pink and white (the ramp's whites and magentas were too hot and the lights washed the floor): the ramp was darkened and saturated, the orb's light and the hit's cut to about half; the orb was a pill (its stretch cut); the sheen's inside was a flat pink disc (made faint and broken, its edge band kept); mode 0's tail grew out of the head with a visible step (it now joins smoothly) and its burst through a pierced body was a huge opaque blob (made a small thin shell).

Evidence (`game/shots/fx/`): `ar<m>-strip`, `-two`, `-five`, `-pierce`, `-five26`, `-miss26`, `-close` (PNG) and a clip per candidate `ar<m>-cand.mp4` (a quick three-rune throw on the goblins).

## Phase 1: the three candidates judged (Codex `gpt-6.2-astra`; blind as X = mode 1, Y = mode 2, Z = mode 0)

Given the frames above, the concept, the sim facts and numbers, the user's words and the checklist. Verbatim:

> | Checklist item | X | Y | Z |
> |---|---|---|---|
> | 1. Compressed Arcane orb at views 14 and 26 | **Pass.** A violet contour holds a white-hot center inside a distinct magenta ball, even at normal zoom (`X-five`, `X-five26`, 0.10 s). | **Pass.** The bright core and colored shell keep the head distinct from its pale wake at both scales (`Y-five`, `Y-five26`, 0.10 s). | **Fail.** The bright nose blends into the grainy magenta plume. At normal zoom the silhouette reads as a single streak (`Z-five`, `Z-five26`, 0.10 s). |
> | 2. Fast, straight flight with a long, tapered wake | **Fail.** The wake lengthens along the traveled path, but the braid stays narrow where it meets the orb and the upright hoops cut across its taper (`X-strip`, 0.033–0.166 s; `X-pierce`, 0.35 s). | **Pass.** The wake builds behind the moving head, fills out near the orb and breaks into sparse motes farther back. Its axis stays straight through the targets (`Y-strip`, 0.033–0.166 s; `Y-pierce`, 0.22–0.35 s). | **Pass.** Successive frames show a short launch puff stretching into a long wedge, broad at the head and pointed at the oldest end (`Z-strip`, 0–0.166 s; `Z-pierce`, 0.35 s). |
> | 3. Directional burst that slows and fades | **Fail.** The first flash gives way to short spokes and glyphs clustered around the struck goblin. Little bright material carries forward into the group (`X-close`, 0.21–0.45 s). | **Fail.** The expanding circles dominate the landing. By 0.30–0.40 s their perimeter is almost fixed and the fade happens in place (`Y-five`, 0.24–0.60 s). | **Fail.** The immediate white flash has force, but it swells into a rounded pink mass. The expanding silhouette shows little of the incoming shot’s direction (`Z-close`, 0.16–0.34 s). |
> | 4. One blast covering the zones and bodies | **Fail.** The front goblin takes a visible hit and the others flash, but a mostly clear gap separates the tight glyph burst from the broad floor sheen (`X-five`, 0.20–0.40 s). | **Fail.** The reach is easy to judge and the bodies flash on contact, but the bright concentric outlines divide the floor into bands. Most of the visible blast sits below the goblins (`Y-five`, 0.20–0.40 s). | **Pass.** A dense center briefly veils the struck goblin, nearby bodies flash, and the color thins into a soft outer footprint around the group (`Z-five`, 0.20–0.40 s; `Z-five26`, 0.30 s). |
> | 5. Rune scaling and five-rune awe | **Fail.** Five enlarges the orb and footprint, but the bright part of the detonation still hugs one goblin. The extra scale is mostly pale floor coverage (`X-two`, `X-five`, 0.10 and 0.30–0.40 s). | **Fail.** The larger orb and much wider circles clearly signal an upgrade. At five, the strongest new impression is the radius of the spell (`Y-two`, `Y-five`, 0.10 and 0.30 s). | **Pass.** Five turns the small hit into a bright, body-sized eruption that spreads across the group and keeps its weight at normal zoom (`Z-two`, `Z-five`, 0.20–0.30 s; `Z-five26`, 0.30 s). |
> | 6. Saturated, cohesive material on pale sand | **Fail.** The orb itself has a strong rim. Up close, the wake resolves into wires and the burst into individually outlined tiles and pale rods (`X-close`, 0.10 and 0.28–0.34 s). | **Fail.** The orb holds its color, but the wake separates into pale beads and the bright pink shockwave lines lose contrast against the paving (`Y-close`, 0.10 and 0.24–0.34 s). | **Fail.** The saturated wake reads against the sand, but its edge is visibly stippled and the burst washes to pale pink over much of its surface (`Z-close`, 0.10–0.24 s). |
>
> | Candidate | Grade | Does it match what the user described? | Single biggest problem |
> |---|---|---|---|
> | X | **ok** | **Partly.** The contained core and repeating hoops convey the concept’s geometric magic in flight. | At impact, the energy stays in a small knot of symbols while the outer sheen expands separately. |
> | Y | **ok** | **Partly.** The orb and trailing wake read in motion, and the discrete shockwave gives the landing a clear radius. | The ring reaching its final size is the dominant event. The compressed magic gets little visible release. |
> | Z | **ok** | **Partly.** The tapered flight, immediate flash and five-rune coverage give the spell weight. | The projectile loses its orb silhouette inside the plume, especially at the normal camera. |
>
> **Refine Z. Runner-up X.** Z already carries the shot’s momentum in its silhouette and gives five runes a substantial landing at view 26. X earns runner-up for a core that stays legible at that distance and a recognizable Arcane motif.
>
> **First change:** Give Z’s leading orb a continuous dark-violet crescent around its front and sides. Keep the white core compact and let the existing tapered plume join through the open rear. Judge that change at `Z-five26`, 0.10 s, where the head and wake currently merge.

**Winner: mode 0** (the knob's default). Runner-up for the stall rule: mode 1.

## Refining mode 0

### Round 1

Changed (Codex's first change and the burst's direction): the head is now an opaque ball of packed magic inside the volume (round, not drawn out behind; a white-hot heart where it faces the camera, magenta swirling round it, a dark violet line at its silhouette), the tail joining through its back; the blast's body washes further on (its centre 0.55 of the reduced ring's radius on, was 0.3) and is drawn out along the line (1.25 of its radius ahead, 0.8 behind, 0.9 across); its white flash shorter (a 0.03 s fall, was 0.05) and its magic cooler at first, so it doesn't wash to pale pink.

Judge (a fresh Claude, Sonnet), on `ar0r1-*`:

> 1 Reads as arcane magic: **Fail.** At view 14 and 26 (strip t=0 to 0.13, five t=0.1) it is a small magenta comet with a bright head. It has no readable compressed orb or white-hot core with a violet rim. In the five sheet at t=0.2 the head washes to pale pink. 2 Emergent tail: **Pass**, mostly. In the strip (t=0.067 to 0.17) and close t=0.1, the tail grows behind the orb, is dead straight, and tapers from about the orb's width. In close t=0.16 it is a very long grainy magenta wedge, but it reads as a smear of particles, not a magic trail. 3 Burst landing: **Fail.** Five t=0.2 to 0.3 and the strip at t=0.23 to 0.27 show a pink disc that fills in and then spreads as a flat swirl on the floor. It is not a fast bursty explosion. 4 One blast, soft border: **Fail.** Dense in the middle and fading outward, but the pale outer ring lingers as a hard-looking outline (five t=0.6). Goblins are inside the blast and washed pink, so they do not look drawn under it. The effect is flat on the floor. 5 More runes read as an upgrade: **Pass.** 6 Material on pale sand: **Fail.** The head, the splash edge and the ring wash to pale pink. There is no dark violet rim, and the blast is a flat translucent disc. Miss26: at the end point (t=0.9) there is a big pale swirl disc, then an empty ring (t=1.1 to 1.3). It does not look like a burst.
>
> **Grade: weak.** Matches: partly. The tail and the scaling with runes match. The orb, the bursty compressed-magic explosion and the cohesive material do not. **Biggest problem:** the landing is a soft pink disc that swirls and spreads, not a bursty explosion. **Changes:** 1. At impact, a hard white-hot flash and a dense magenta puff shoot out in about 0.1 s, then slow and fade, thrown mostly forward, with no flat swirl disc. 2. Make the orb a visible object: a bright white core, a saturated magenta shell and a dark violet rim line. 3. Keep the blast saturated magenta and drop the lingering pale ring; let the outer edge feather out in the same colour.

(Not comparable with Codex's "ok" in phase 1: verdicts compare only within one judge's call.)

### Round 2

Changed (all three of the critic's asks): the blast is a puff with height (its centre rises to three quarters of the reduced ring's radius and on, its height 0.75 of its radius, was 0.55 and settling to the floor), out in about 0.05 s (was 0.09) and gone by about 0.34 s, its noise streaks rushing straight out from the burst instead of a spiral, denser (more covering, so saturated, not pale); the sheen's edge band in the same deep magenta as its inside, feathering out, and gone by 0.6 s (was 0.85) so no outline lingers after the burst; the orb's ball a little bigger (0.9 of the head) with a wider white heart and a thicker dark violet line.

Judge (a fresh Claude, Sonnet), on `ar0r2-*`:

> 1 **Fail.** The orb is a small magenta dot with a white core and reads as magic, not a rock (strip t=0.0333-0.1332). But it is a plain glow with no dark violet rim and no compressed-orb structure. In five26 at t=0.1 it is tiny. 2 **Pass**, mostly. The tail is dead straight, emergent, and tapers (strip t=0.0999-0.1665; close t=0.1-0.16). 3 **Fail.** At impact the burst fills in 2-3 frames as a dense, opaque, fluffy magenta cloud with little directionality, then collapses to a flat disc by t=0.3-0.4. 4 **Fail.** The cloud is very dense and opaque (five t=0.2-0.24); it hides the goblins, which is the opposite of the user's earlier note about the Frost boulder. The outer border is a soft floor disc (five t=0.3-0.4), which is good. The two zones read as separate things: a solid cloud, then a faint disc. 5 **Fail.** Five is only a bigger blob and disc than two. 6 **Fail.** The fluffy magenta cloud is a mass of opaque sprites (close t=0.21-0.28). There is no dark rim. The saturated magenta holds up on the sand.
>
> **Grade: weak.** Matches: partly. **Biggest problem:** the impact is a thick, opaque, lingering magenta cloud that hides the goblins and has no bursty, directional shape. **Changes:** 1. A thin, bright, fast flash and magenta shell that expands in about 0.1 s and fades, goblins visible through it, fanning forward. 2. Thicken the orb: a saturated magenta body, a white-hot core and a dark violet rim, so it reads at view 26. 3. At five, add a crisp shockwave and sharp shards, not just a bigger cloud.

(The judge read the Frost note backwards: the user wanted that burst to obscure the goblins *more*. Its point on the orb holds: the volume's orb doesn't hold at view 26.)

### Round 3 (mode 3: the stall rule)

Two rounds of "weak" with no gain, so the stall rule: switch to the runner-up. Phase 1's judge found mode 1's drawn orb the most readable at both cameras (its biggest problem was its blast) and mode 0's tail and blast its strengths; the round judges agreed on the tail every time and asked for the orb twice. So **mode 3**: mode 1's drawn orb (white-hot centre, magenta swirls, dark violet rim line) leading mode 0's ray-marched tail (the volume's own head and core glow off), mode 0's burst (round 2's puff with height and radial streaks), thinner (its density 9, was 13, so bodies show through as it thins) and mode 1's curling blades and spun-out runes over it for the crisp parts. The charge is the drawn orb with the streaks and runes.

Judge (a fresh Claude, Sonnet), on `ar3r3-*`:

> 1 **Fail.** The orb is a magenta ball with a pale core and a dark rim (five t=0.1, close t=0.1), so it is arcane-coloured and not a rock. It is small and plain at view 26, and it has no tendrils or compressed-energy detail like the concept sheet. 2 **Pass.** The tail is dead straight, tapers, and is clearly left behind the orb (close t=0.16 shows it about 4 orb widths long). 3 **Fail.** The burst is fast and dense (strip t=0.2-0.27) and washes forward along the flight line. But the front then stops as a hard-edged disc and fades in place (five t=0.3-0.4). The white shard sprites look like confetti. 4 **Pass**, partly. One dense blob with a soft pale outer skirt; goblins are covered at t=0.2-0.3. 5 **Fail.** A scale-up of the same effect, no extra awe. 6 **Fail.** The burst is an opaque magenta flat-colour mass with fur-like edges, and the white shards look like stuck-on sprites. The colour is saturated and not washed out.
>
> **Grade: weak.** Matches: partly: the speed, a long tail and a forward-washing burst, but not the "tank of compressed magic exploded". **Biggest problem:** the burst is an opaque, flat magenta cluster that expands and halts as a disc and then fades in place. **Changes:** 1. Translucent and layered (white-hot flash into magenta thinning outward), decelerating and fading before its edge stops. 2. More compressed-magic detail on the orb (swirls, a brighter core, a halo). 3. Thin energy streaks thrown forward instead of the confetti.

### Round 4 (mode 3)

Changed (all three): the burst never stops (still drifting out at 0.6 of the reduced ring's radius a second as it thins, its outer sheet's front too), thins from its middle outward (its body falls off faster) and is more see-through (density 6.5, was 9); the outer sheet and the floor's sheen go sooner (by 0.5 s and 0.45 s), so nothing sits as a disc fading in place; the blades thinner and magenta with a fine white core (not white rods); the runes flung out fewer (1 + n/2); the orb's halo wider and brighter and its swirls darker against the body.

Judge (a fresh Claude, Sonnet), on `ar3r4-*`:

> 1 **Pass.** The orb is magenta with a white-hot core and reads as magic at view 14 (five, t=0.1) and view 26. It is a flat, faintly marbled disc, so it is less rich than the concept. 2 **Pass.** The tail is straight and tapers (strip t=0.13-0.23 s; close t=0.16 s) and it is emergent. 3 **Fail.** The burst is a pink cloud that swells (five t=0.2-0.3, close t=0.28) and fades into a ring. It does not shoot out at once and decelerate. White streaks are the only sign of speed. 4 **Fail**, partly. One soft-edged blast, dense in the middle and thin at the rim; but a flat opaque pink disc, the goblins tinted through it. A faint ellipse gives the outer border. 5 **Fail.** Two versus five differs only in size. 6 **Fail.** Washed, flat bubblegum pink with no dark violet rim and no depth.
>
> **Grade: weak.** Matches: partly: the orb and the straight, fast, tapering tail match; the "compressed tank of magic exploded" burst does not. **Biggest problem:** the burst is a slow, flat, opaque pink puff. It has no violent initial release, no dark or white-hot structure and no directional throw. **Changes:** 1. A violent first 0.1 s: a white-hot flash and fast magenta shards thrown out along the flight, decelerating hard, the puff secondary. 2. Depth and contrast: translucent layered wisps with a dark violet edge. 3. Five runes: a crisp discrete shockwave ring and a denser, more violent blast.

The burst's problem had stood for four rounds while the orb and tail were fixed. So I took the stall rule's other branch and asked an advisor (Codex, once) for a different approach to the burst.

Before the advisor answered, the user saw the round-4 sheets and said: **"Arcane explosion should look less like gas."** This settled the question: the ray-marched burst volume, a cloud by construction, is gone from mode 3.

The advisor's answer was a forward rupture with a ground shock. Its timeline:
- 0-35 ms: a white-hot flash over the full-hit zone, its dark violet rim split into three arcs opening downrange.
- 5-150 ms: seven tapered plasma strands, three in a narrow forward fan, two to the sides and two short ones back. Each has a white core and a thin #4a1450 edge, two lift to goblin-chest height, and they draw in from the root while the tips still travel.
- 10-210 ms: a broken low polygonal wall with a bright top lip, its centre shifting on 0.3 of its radius, reaching 80% of the outer ring by 75 ms and fading facet by facet near the border.

It said to cut the filled body, the continuous shell, the low sheet and the floor sheen, and keep the orb and tail. This is not a gas volume, so I built from it together with the coordinator's list (magic circles, afterimage rings, a faint residue).

### Round 5 (mode 3: the release, all discrete)

`release()` in `missile-arcane.ts`; the volume now draws only the tail in mode 3. The burst is:
- the flash with the orb's rim breaking into three arcs;
- a magic circle with six glyphs on the floor at the impact;
- 7 + n thrown strands, each pointed and widest near the tip, with a white-hot core and a dark violet edge, under drag, the root drawn in after the tip;
- the shock, a broken upright wall with a bright lip and a dark line under it, thrown out under drag to the outer ring with its centre shifting on 0.3 of its radius, plus a floor band at its foot;
- afterimage rings on the floor where the wall has stepped out;
- a faint violet residue.

First sheet `ar3r5-five.png`: no gas. But the burst was too faint and small at view 14, and it weighed less than the tail.

### Rounds 6-8 (self-checks before the judge, plus the coordinator's notes)

The coordinator's notes: at five runes the burst should be the brightest and biggest thing for about 0.15 s, with the pieces lasting (the rings and wall to about 0.6 s, the residue to about 1.5 s). The tail read as a flat pink smear and should take the card's value ramp.

Changed:
- **Thrown strands:** about three times wider, deeper magenta, more opaque, and reaching further (1.2 of the reduced ring along the flight); the forward pair lifts to head height (1.5 u).
- **Flash:** twice the size and white.
- **Wall:** more opaque and a deeper magenta. It is thrown over 0.5 s (drag 16), its afterimage rings step out every 45 ms to 0.46 s, and the magic circle lasts 0.5 s.
- **Residue:** faint dark violet threads rising over 1.1-1.5 s, not clouds.
- **Tail:** a value ramp across it in the volume (a white core line, then magenta, then a dark violet edge, by distance from its axis).

Judge (a fresh Claude, Sonnet), on `ar3r8-*`:

> 1 **Fail.** A small magenta orb with a white core and dark rim (five t=0.12); a pink dot at view 26. 2 **Pass** (with a caveat). Straight, long and tapering, left behind; a cone more than tendrils. 3 **Fail.** A pale white-pink puff at t=0.2, then a flat ring racing to an edge; no violent burst, faint. 4 **Fail.** Thin outlined rings, no dense core, goblins barely marked. 5 **Fail.** Two and five almost the same, five only a bigger ring. 6 **Fail** (partly). The tail reads on the sand; the blast is pale, washed and translucent. 7 **Fail.** A soft whitish cloud at t=0.2-0.21 (gas-like); few, small shards; not the brightest thing on screen.
>
> **Grade: weak** (leaning terrible for the burst). Matches: partly. **Biggest problem:** the landing has no energy: no big bright flash or hard-edged shell, a puff and a thin dim ring. **Changes:** 1. A white-hot flash filling the blast radius for about 0.1 s. 2. A saturated magenta shell or wall stepping out in visible stages, and many thick magenta shards and sparks thrown downrange, covering the goblins. 3. Scale the blast with the runes: modest at two, huge at five.

### Round 9-10

Changed:
- **Flash:** the soft flash glow now lasts 0.05 s (as wide as the reduced ring), with an orb pop of 0.03 s.
- **Pressure shell:** a hard ring with a white core at chest height, thrown out to the reduced ring in 0.16 s and thinning.
- **Floor bands:** a crisp white line on a saturated magenta band with dark violet edges. The wall's floor band is 0.2 + 0.05n wide, its afterimage rings are wider, and the band pieces meet edge to edge (round ends beaded where they overlapped, a dot pattern).
- **Sparks:** 12 + 6n + 2·r3 sparks thrown mostly downrange, falling.

Judge (a fresh Claude, Sonnet), on `ar3r10-*`:

> 1 **Fail.** A small comet at t=0.1-0.12; a tiny pink dart at view 26. 2 **Pass** (partly). Straight, long, tapering, emergent; starts narrower than the orb. 3 **Fail.** A pale flash with spiky shards, then a flat ring creeping out to an edge and stopping (t=0.27-0.4); little wash along the flight. 4 **Fail.** The outer ring is a thin hard outline, the inside mostly empty. 5 **Fail.** Two, three and five look almost the same. 6 **Pass** (partly). Saturated magenta reads on the sand; the burst at t=0.2 goes pale. 7 **Pass** (partly). "It does not look like gas, which is good"; but it is not bright or big for 0.15 s.
>
> **Grade: weak.** Matches: partly. **Biggest problem:** "the burst has no peak... it turns into a thin expanding ring that stops." **Changes:** 1. A huge white-hot flash and a thick magenta shell slamming out in about 0.1 s, scaled by the runes. 2. A dense magenta wash over the goblins fading to a soft edge in place of the thin outline; bold shards along the flight. 3. A bigger, brighter orb.

### Round 11

Changed:
- **Flash:** 0.08 s, as wide as 1.1 of the reduced ring.
- **Brand:** a disc burned on the floor over the reduced ring (white heart, saturated magenta, dark violet rim), gone by 0.32 s.
- **Strands:** reach scaled by the runes (0.8 + 0.08n).
- **Wall:** it never halts. It goes fast out to 0.85 of the outer ring in about 0.1 s, then keeps drifting on at 0.5 of the outer ring a second as it fades by 0.4 s, and its facets go as they cross the outer ring.
- **Afterimage rings:** six, to 0.4 s.
- **Orb:** 1.3 of the sim rock's radius (knob `size` default).

Judge (a fresh Claude, Sonnet), on `ar3r11-*`:

> 1 **Pass.** A magenta orb with a bright core and a dark-magenta tail (t=0.1-0.12, view 14); a small pink dart at view 26. 2 **Fail.** A tapering wedge, but a thin dart; fades quickly. 3 **Fail.** "At t=0.2 a white-pink milky dome (gas-like)", then flat rings; no compressed pop. 4 Partly. A thin ring marks the outer zone; the dome washes the goblins out; nothing left at t=0.7. 5 **Fail.** Two, three and five almost the same. 6 Partly. The burst goes pale pink-white. 7 **Fail.** The t=0.2 dome is a soft white volume; the blades are small and crowded.
>
> **Grade: weak.** Matches: partly. **Biggest problem:** "the explosion is a pale, milky, flat dome that blows out to pink-white." **Changes:** 1. A one-frame white-hot flash, then 12-20 hard magenta shards flung along the flight, dark violet rims, slowing under drag. 2. Scale hard with the runes: thick saturated circles to about 0.6 s at five. 3. A bigger orb with a visible white core and a wider tail near the head.

### Round 12 and the final

Round 12:
- **The milky dome:** it was the brand disc's white heart, as wide as a third of the reduced ring. The brand is now magenta throughout (a magenta centre line, a dark violet rim), and the white flash glow lasts 0.035 s.
- **Strands:** 8 + 3n (20 at five runes).

Sheet `ar3r12-five.png`: no white dome. A saturated magenta disc, a fan of shards and sparks, the shell's thin ring and the wall going out.

Final check (Codex `gpt-6.2-astra`, text only, frames `ar3r12-five` and `ar3r12-two` attached; it suggests, it doesn't grade):

> **What reads well.** The violet rim holds the white-hot core together, and the tapering tail makes the straight flight easy to follow against the sand. The five-rune hit has a visibly wider footprint than the two-rune hit. The broken bright lip gives that footprint a crisp edge, especially as the flash clears.
>
> **Two changes I'd make for motion.** 1. From about 0.20 to 0.27 s, the forward fan reads like a fluted pink fan hanging open. Its tips travel, but the silhouette changes little after the initial snap. Give the strands staggered lifetimes with faster root retraction. Gaps would open back toward the impact point while the tips are still moving, so the burst would seem to tear free. 2. On the five-rune hit, several bright arcs overlap the enemies at once. I can see how far the spell reaches more easily than I can see where the full hit landed. Let the compact inner brand carry the brightest floor mark. A brief dark-violet hold there would keep the point of contact readable on the sand as the outer lip travels forward.
>
> **What still reads as gas.** The soft pink fill between the five-rune strands merges them into a single swelling plume. The two-rune burst has more visible sand between its spikes and reads more like a magical fracture. I'd aim for that same open space at five runes by narrowing the glow around each white core.

Taken (round 13):
- **Strand roots** draw in faster and at staggered rates, so gaps open back toward the impact while the tips still travel.
- **Strands at five runes** are narrower (0.18 + 0.02n wide), so sand shows between them.
- **The flash glow** is capped at 1.8 u. On a fully charged throw it had grown to a white dome over the 2.75 u reduced ring (`ar-final-5-long`, round 14).

Not taken (open): the inner brand as the brightest floor mark with a dark violet hold.

**Final state:** `ar3r13-five.png`. Mode 3 is the default. No final judge round was run after rounds 12-14; the last Sonnet grade, round 11, was weak.

## Open issues

- **Grades:** every Sonnet judge since round 1 graded it weak. The recurring complaints:
  - Two, three and five runes look too alike. On a quick throw the sim's rings grow only with the carried count (five: about 0.45 / 1.65 / 3.1 u).
  - The orb reads small at view 26.
  - The burst lacks a peak "tank exploded" moment.
  Round 12 onward (no white dome, 20 strands, sparks) has not been judged by a fresh judge.
- **Long flight (`ar-final-5-long`, view 26):** the impact frame still shows a pale blob for one or two frames (the orb pop and flash), and the burst is small at that distance.
- **Expose has no 3D body status look.** The outer ring takes Expose alone, and nothing on the goblins shows it.
- Codex's inner-brand hold, not tried.
- **Mode 3's code:** the volume's gas blast is skipped for mode 3 by `uHeadOn`, and `blastCommon` returns early for it. Modes 0-2 keep their old bursts for comparison.

## Clips

In `tools/spell-fx-review/vid/`:
- **Candidates:** `cb19-arc-m0-cand.mp4`, `cb19-arc-m1-cand.mp4`, `cb19-arc-m2-cand.mp4` (and `cb19-arc-m0r2.mp4`, mode 0 after round 2).
- **The final:** `cb19-ar-final-2-tap.mp4`, `cb19-ar-final-5-tap.mp4` and `cb19-ar-final-5-long.mp4` (a fully charged throw, view 26, a long flight).
