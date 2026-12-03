# The Ice volley, phase 1 (2026-12-03)

Recipe `earth,water,cold/force` (the lab and the game also take `earth,ice/force`: Ice is pressed as Water then Cold and they combine in the queue), and with more Ice `earth,ice,ice/force` (= `earth,water,cold,water,cold/force`) up to `earth,ice,ice,ice,ice/force`. Earth's missile with Ice in it isn't one boulder: the sim fires **three ice shards one after another**, 4 ticks apart, fanned 0.006 turn (about 2°) either side, at 32 u/s (`effects.ts` `fireSpell`, `case 'missile'`, `if (p.freeze)`; `SHAPES.iceShardSpeed`, `iceShardGap`, `iceShardFan`, `iceShardShare`). Each is a type-1 missile with `PF.freeze`, radius 0.16 + 0.04 per Earth rune, life `missileLife` 1.4 s (about 45 u), pierce on a full charge. The volley **doesn't splash** (`splashes()` excludes `PF.freeze`; the [speed and splash decision](../../decisions/design/2026-12-03-missile-speed-and-splash.md): "its three shards spread the hit already"), so `MissileRec.rings` is all 0 and there is no sim zone to draw over. The record's `n` is all its runes (Earth + Ice, 2 to 5); the shards don't grow in the sim with more Ice (only their damage), so the look grows them.

File `game/packages/client/src/view3d/fx/missile-ice.ts` (class `IceVolley`, registered with `EarthFx.carry(ICE_VOLLEY, …)` in `view3d/spells3d.ts`). The structure knob is `3d.missile.ice.mode` (0, 1, 2); also `size`, `trail`, `burst`, `light`.

**The hook change** (outside the look's own file, in `fx/missile-look.ts`): a new key `ICE_VOLLEY = 101`; `rockKey` returns it for a type-1 missile with `PF.freeze` (heal-stones and coated shots still 0); `specKey` returns it for an Earth missile spec with `spec.freeze`. Nothing else changed: earth.ts already tracks any keyed missile once its `wait` is over (`!m.wait[j]`), so each shard is its own `MissileRec` from the step it leaves the staff, ends on its `fizzle`, and the stand-ins step aside through the same `drawsCarried` / `chargesCarried`. The charge (`ChargeRec`) now reaches the look too.

## The concept and the motion line

The pick (by Claude, waiting on the user; the db's `answers/combo-16-ice-concept` has no answer yet): [`missile-ice-1.jpg`](../spell-concepts/missiles/missile-ice-1.jpg), panel 1: three long faceted javelins of clear teal ice with thin white mist trails, clearly bigger than the Shard stream's shards; the bottom row's charge (three crystals fanned at the staff), hit (each javelin bursting into clear chunks and glitter on a goblin) and aftermath (scattered chunks and glitter on the floor, nothing stuck in anyone). Runner-up: panel 3 (broad flat arrowheads with streaked trails).

Motion line: three javelins leave the staff one after another a beat apart, fanned a little, very fast and rigid (no wobble, no tumble); each bursts where it hits into clear chunks thrown on and glitter drifting on, and nothing sticks.

## The user's words

- 2026-11-11 (the 2D Earth missiles review, [log](../../decisions/log.md)): Earth + Water + Cold "looked like a single crystal: three slightly staggered shards with three hits would be better, flying much faster for their shape"; then "launch Earth + Water + Cold's shards a little staggered rather than spaced out along their path".
- Ice's card ([spell-look.md ## Ice](../../systems/spell-look.md#ice)): the Shard stream "it's not beams of ice, its individual shards flying... Its little bit like hail hitting - chaotic"; its mist "a result of the shards"; then "Ok, that's great. I think we can close on shards now". On bodies "a shard that hits bursts as on the ground (nothing sticks in a body: pierced is not a status)". The rubric: "I don't really like the square ice cube".
- The user is unsure about the Ice ring and Ice burst (`card-ice-general`): nothing here builds on them.
- Every missile (the brief): "the ball should be faster and the tail should get longer"; "tail should be an emergent property of the movement rather than baked in"; "with real movement speed, the tail has to be significantly longer to give the right impact"; "enough awe at 5 runes"; "what works in motion is very different than what works in a still image"; not "a very obvious cluster of opaque sprites"; always a long-flight clip ("It's hard to tell since all these clips are at a very short travel distance"); and on another boulder, "I don't see the actual mudball in the pictures, just the impact".
- No evenly spaced dots or beads (the user's rule, memory `no-dot-patterns`).

## The spec

- **Job:** three quick, hard hits you can see coming down one line: who threw them, the line they fly, and that each one strikes something.
- **Silhouette:** a long, sharp, faceted javelin of clear teal ice, rigid, with a thin pale trail; three of them in a short staggered file.
- **Leading element:** Earth's missile gives the delivery (thrown, straight, hard, three hits); Ice gives all of the material: clear glassy ice (the card's deep teal body to white edges, a bright cold rim, fracture planes, the sun's glint), its breath-like mist and glitter. No stone, no snow, no Cold frost.
- **Movement:** 32 u/s, dead straight, rigid (at most a slow rifled spin about its own axis for glints). The trail hangs where it passed and is short-lived (a third of a second or so), so the javelin, not the trail, reads first.
- **Colour:** `#0f5a70` → `#2a93b0` → `#78cde2` → `#e9fbff`, darker teal toward the silhouette so it holds on the pale warm floor; light `0xbff4ff` only on a burst.
- **Timing:** charge (three small javelins crystallising, fanned, glints drawn in), launch (each appears at the staff as it leaves), flight (0.1 s to a near goblin, up to 1.4 s on a miss), burst (a flash under 0.12 s, chunks arcing on and sliding to a stop, melting in 0.55 to 1 s, glitter drifting on for up to 1.2 s).
- **Size:** javelins 1.8 u long at 2 runes to 2.55 u at 5 (the stream's shards are about 1.1 u), radius 0.14 to 0.215 u.
- **Runes:** 2 small javelins, a few chunks; 5 big javelins, 20 chunks and about 33 glints a burst, a stronger flash and light. Three bursts in a group is the awe.
- **Budget:** at five runes, three javelins, about 60 chunks, about 100 glints, the trail pieces.
- **Not:** a beam or a single crystal; snow or frost (the Frost boulder); a stamped round cloud; anything sticking in a body; beads along the trail.

**The checklist** (pass/fail per version):

1. Reads as ICE (clear, hard, glassy, teal-white), not snow, stone or energy, at view 14 and 26.
2. Each shard is clearly visible in flight at 14 and 26, as a long javelin, three of them, staggered.
3. Fast, straight and rigid in motion (1/30 s strip); the trail is shed by the movement, short, and never a hose back to the staff.
4. Each hit bursts into clear chunks and glitter carried on along the flight; nothing sticks; no round stamp.
5. More runes look like an upgrade (bigger javelins, bigger bursts); five gives some awe.
6. Material, not objects; no evenly spaced dots or beads; the bursts don't hide the goblins for long.

## The candidates

All three share the hook, the sizes above, the burst (a white flash, `5 + 3n` clear chunks thrown on in a ±1 rad cone, arcing down, sliding and melting; `8 + 5n` glints drifting on; a breath puff carried on; a pale light), a half-size burst past each body a charged shard goes through, and the charge (three small javelins fanned at the staff, glints spiralling in).

- **Mode 0, javelin mesh in breath:** a six-sided faceted javelin mesh (`ice-spikes.ts` `facetGeometry`) in the clear-ice shading (iceMaterial's look 1, rewritten self-lit because the effects scene has no lights), turning slowly about its own axis; behind it torn wisps of breath laid along the line it flew, hanging where it passed, puffing out and sinking, a crystal glinting in them now and then.
- **Mode 1, all painted:** no mesh: the Shard stream's painted shard (`ice-shards.png`) drawn javelin-long; behind it one bright motion streak (a white core, a teal edge, tapering back over `2.2 + 0.35n` u), and glints shed along the line, drifting and falling.
- **Mode 2, arrowhead in a vapour ribbon:** a broad flat four-sided arrowhead mesh (the concept's panel 3) in the same shading, rigid, and one continuous vapour ribbon from behind it back along its line, its noise fixed in the world, thin at the head and widening, tearing and fading behind.

Before judging, after a first look: the javelins grew (they were 1.45 u and 0.1 u radius and read as slivers at view 14), their edges darken toward the silhouette, and the trails were cut to about a third of a second (mode 0's breath hung for 0.7 s and drew a 20 u hose back to the staff on a long throw).

Evidence (`game/shots/fx/`): `iv<m>-strip`, `-close`, `-hit2`, `-hit5`, `-five26`, `-long5` (PNG), and a clip per candidate (`iv<m>-cand.mp4`, copied to `tools/spell-fx-review/vid/cb19-ice-m<m>-cand.mp4`: a quick 3-rune throw into the goblins).

## Phase 1: the three candidates judged (Codex `gpt-6.2-astra`; blind as X = mode 1, Y = mode 2, Z = mode 0)

Given the 18 sheets above and the concept, with the brief `game/shots/tmp/iv-judge-head.md` (the sim facts, the user's words, the checklist). Verbatim:

> **X — ok. Match to the user and concept: partly.** Its biggest problem is the silhouette. The forked rear and broad, white-flashing faces make a good match for the runner-up arrowhead. The picked javelin has a longer, simpler point and more clear teal through its body.
>
> 1. **Ice — pass.** At view 14, the middle shard has a deep teal face and a sharp white edge (image 1, 0.1665 s). That color split survives at view 26 (image 6, 0.45 s), although the strongest glint briefly turns almost an entire shard white (image 2, 0.30 s).
> 2. **Three visible, staggered javelins — fail on shape.** The launches are distinct in image 1 at 0.0333, 0.0999 and 0.1665 s, and all three are easy to pick out in image 6 at 0.45 s. Even at that distance, the flared backs make them read as three arrowheads.
> 3. **Motion and trail — fail on trail length.** In image 1 from 0.1998 to 0.2997 s, the points advance quickly on nearly straight paths and hold their shape. The glitter is visibly shed, but by 0.3996 s it still traces nearly the whole gap from the staff to the rear shard.
> 4. **Hit — pass.** Image 3 shows a flash on the first goblin at 0.13 s while the following shards are still in flight. By 0.60 s, chips and glitter have spread forward and to the side. By 1.10 s the projectile has cleared, with no embedded shaft or round floor mark.
> 5. **Rune upgrade — pass.** Compare images 3 and 4 at 0.10 s for the larger blades and at 0.60 s for the larger cloud of broken ice. Five has punch, although at 0.07 s the rear of a blade protrudes behind the wizard in image 4, weakening the sense that it leaves the staff tip.
> 6. **Material and clutter — pass, narrowly.** The glints vary in spacing in image 1 at 0.3663 s, and the goblin silhouettes are readable again in image 4 at 1.10 s. Up close, the repeated four-point stars in image 2 at 0.50 s are conspicuous enough to look like individual decorations.
>
> **Y — weak. Match to the user and concept: partly.** Its biggest problem is the pale, squat projectile. The facets give it some volume up close, but at game distance it looks like a gray-blue wedge.
>
> 1. **Ice — fail.** Image 7 at 0.1998 s shows pale blue-gray faces with little separation between the body and rim. At view 26 in image 12 at 0.45 s, the teal depth and bright cutting edge of the concept are both missing.
> 2. **Three visible, staggered javelins — fail on shape.** Three separate bodies are clear in image 7 at 0.1665 s and image 12 at 0.45 s. Their broad middles and short tapers give them the proportions of cut stones.
> 3. **Motion and trail — fail on trail length.** Image 7 from 0.1332 to 0.2331 s shows fast, rigid travel and a small fan opening up. By 0.3996 s, pale overlapping wakes fill much of the space behind the volley, and image 8 at 0.50 s shows broad ribbons remaining after the heads have left the frame.
> 4. **Hit — pass.** In image 9 at 0.13 s the flash lands on the front goblin. At 0.60 s there are discrete translucent chips beyond contact, and at 1.10 s the effect has cleared without a lodged projectile or circular stamp.
> 5. **Rune upgrade — pass.** The five-rune heads in image 10 at 0.10 s have visibly more bulk than the two-rune heads in image 9. The difference is strongest at 0.60 s, when five throws a much fuller burst of fragments around the target.
> 6. **Material and clutter — pass.** The wake breaks into uneven wisps without a dotted cadence in image 8 at 0.30 s. The five-rune burst still leaves the surrounding goblins identifiable at 0.60 s and clears by 1.10 s in image 10.
>
> **Z — ok. Match to the user and concept: partly.** Its biggest problem is the wake. At the far camera the white plume becomes the most visible part of the cast, and the thin javelins disappear into it as they cross the goblins.
>
> 1. **Ice — fail.** The slender facets catch a convincing highlight at view 14 in image 13 at 0.1998 s. At view 26 in image 18 at 0.45 s, the bodies lose their dark teal interior and the broad white vapor makes the overall cast read as frost.
> 2. **Three visible, staggered javelins — fail on far-camera visibility.** Image 13 at 0.1998 s gives the cleanest view of the picked silhouette: three long, narrow points, slightly staggered and beginning to fan. In image 17 at 0.20 s, it is hard to distinguish each head where the volley crosses the goblins.
> 3. **Motion and trail — fail.** Image 13 from 0.1665 to 0.2664 s shows quick, straight travel with stable points. By 0.3996 s the accumulated puffs form a continuous plume back toward the caster. Image 18 at 0.45 s makes its size especially clear.
> 4. **Hit — pass.** Image 15 at 0.13 s places the first flash at contact, and at 0.60 s the ice has broken into chips and glitter that carry beyond the target. At 1.10 s there is no visible shaft or round impact mark.
> 5. **Rune upgrade — pass.** In images 15 and 16 at 0.10 s, five gives the slivers more length and breadth. The strongest payoff is the burst at 0.60 s, where the five-rune hit throws visibly larger chunks across more of the group.
> 6. **Material and clutter — fail.** Image 18 at 0.45 s shows overlapping, rounded white puffs, individually conspicuous across the flight path. Their spacing is irregular and the goblins are clear again in image 16 at 1.10 s, but the trail looks assembled from smoke sprites.
>
> **Refine X.** Its teal faces and sharp edges keep the projectile readable at both play distances. First, stretch the forward taper, narrow the shoulders and simplify the forked rear, keeping a teal face visible through the brightest glint. Second, shorten each shard’s wake to roughly one body length, with a thin taper of vapor and occasional chips so the floor shows between launches.
>
> **Runner-up: Z.** Borrow the proportions of its javelin in image 14 at 0.14 s. The long ridge and uninterrupted point are the closest match to concept panel 1. Give that shape enough depth to carry X’s teal face at view 26.
>

**Winner: mode 1** (now the knob's default). Runner-up for the stall rule: mode 0 (its javelin's proportions, the closest to panel 1).

The coordinator, on mode 0's strip before the verdict: the javelins thin and pale and barely reading on the warm sand while the white breath trail was the most visible thing; give the ice value contrast like the Shard stream (a dark steel-teal edge, deep teal in the body, bright white glints, a bit more girth), keep the trail thinner and fainter, and judge the flight on a longer throw too. From round 1 every judged set adds `-far3` (a 4-rune throw into goblins about 12 u away, the lab's `far` scene).

## Refining mode 1

### Round 1

Changed (the phase-1 judge's asks): the painted shard drawn narrower than its cell (half-width 0.3 of its length, was 0.42) and 1.25 of the javelin's length, so it reads as a long javelin, not an arrowhead; the cell's forked back thinned away; its back hidden until it has cleared the staff (it poked out behind the wizard at launch); the glint across it a third as strong (the brightest turned a whole shard white) and only toward its point; the trail about one body length: the streak `1.1 L` (was `2.2 + 0.35n` u) and fainter, the shed glints living 0.13 s (one in six 0.4 s, as a chip; they lived 0.5 s and traced the whole line back to the staff). Evidence `iv1r1-*`.

Judge (fresh Claude, Sonnet), verbatim:

> **Grade: ok** (the top of ok, not yet good).
>
> 1. Ice: PASS at view 14 (iv1r1-strip, t=0.2 to 0.33 s). Teal-to-white faceted slivers with a bright rim, glassy and not snow or stone. The close view (t=0.2 s) confirms facets and edge glints. At view 26 (long5, t=0.2 s) it shrinks to pale blue streaks that read as ice only loosely. It is weaker than the concept's chunky clear crystal.
> 2. Visible javelins, three, staggered: PASS at view 14 (strip t=0.2 to 0.4 s). FAIL-ish at view 26 (long5 t=0.3 s; five26 t=0.1 s): thin, nearly white slivers about the width of a goblin hat, and at 4 to 5 runes they bunch into one streak. Net: pass at 14, marginal at 26.
> 3. Fast, straight, rigid, short trail: PASS. In strip t=0.1 to 0.4 s they fly dead straight with no hose and only a faint spark tail. In hit2 t=0.03 to 0.13 s the three shards lie nearly on one line, so the stagger is hard to see at short range.
> 4. Hit bursts: PARTIAL, leaning FAIL. In hit2 t=0.13 to 0.3 s there is a white flash plus a cloud of chunks, and nothing sticks. But the burst is a round white bloom (hit5 t=0.18 to 0.3 s) that reads as a stamp or puff, not chunks carried along the flight. The empty-floor hit (long5 t=0.6 s) leaves a pale cream-white disc on the floor. The chunks themselves do look like ice, and the burst clears by about 1 s.
> 5. Rune scaling: PARTIAL. 5 runes gives a longer, brighter javelin cluster and a bigger chunk cloud, but the size gain is modest, view 26 gives no awe, and the charge frame (five26 t=-0.5 s) is one small crystal at the staff.
> 6. Material, not objects: PASS. No beads, no evenly spaced dots. The bursts do not hide the goblins for long. The minor issue is the white bloom flash.
>
> **Does it match?** Partly. The motion matches: three fast, rigid, staggered ice javelins with no hose, and nothing sticking. The look falls short of the concept's bold javelins and its chunk-and-glitter bursts.
>
> **Biggest problem:** the hit is a round white flash and a cream disc rather than clear chunks carried on along the flight. Secondary: the javelins too thin and low-contrast at view 26 and at 4 to 5 runes.
>
> **Changes:** 1. Rebuild the hit: remove the white bloom and the floor disc; 10 to 20 faceted teal chunks that keep the shard's forward velocity, a glint flash for 1 or 2 frames, drifting glitter, a faint cold-blue light. 2. Fatter, more saturated javelins (1.5 to 2 times the width), scaled with runes; a three-crystal fan at the staff for the charge. 3. Spread the three shards so three separate hits read in the first 0.1 s; a bigger burst at 5 runes.

(Change 3's spread is the sim's fan, 2° either side: not the look's to change. The charge does draw three crystals; at view 26 they were too small to tell apart.)

### Round 2

Changed (round 1's asks): the burst rebuilt around the chunks: the flash a two-frame glint (0.06 s, smaller), the light a faint cold blue (it lit a cream disc on the sand), the breath puff at a third; `8 + 3n` chunks, larger, three in four kept in a narrow cone on along the flight at 4.5 to 10.5 u/s, a quarter kicked wide; the painted javelin wider (half-width 0.36 of its length) and growing faster with runes (`1.8 + 0.32 (n - 2)` u); the charge's three crystals larger and fanned wider. Evidence `iv1r2-*`.

Judge (fresh Claude, Sonnet), verbatim:

> **Grade: ok** (leaning weak on the hits at charge 2).
>
> 1. Ice look: PASS. close at 0.2 s and 0.3 s show faceted teal-to-white glassy shards with a bright rim and glints. At view 14 (strip 0.2 s to 0.4 s) and view 26 (long5 0.45 s) they read as pale-blue ice, though thin. The hit bursts (hit5 0.3 s and 0.6 s) look more like white snow or foam than clear glass.
> 2. Visible javelins, three staggered: PASS (marginal at view 26). The strip at 0.1 s to 0.4 s shows three distinct shards with a middle one offset sideways. At view 26 (five26 0.1 s, long5 0.3 s) they shrink to small blue dashes, readable but weak. far3 0.15 s to 0.3 s shows the shards stretched into long thin needles, which is good.
> 3. Fast, straight, rigid, short trail: PASS. The shards hold a constant shape across the strip, with no hose and only small sparks. The fan stays tight, as the sim dictates. The shards are chunky and arrowhead-like rather than long javelins at 14 u, a small miss against the concept.
> 4. Burst: weak, borderline FAIL. At hit2 0.18 s the hit is a small pale-blue puff. At hit5 0.18 s and 0.3 s it is a white-blue round cluster sitting on the goblins like a stamp. It does carry on as chunks (hit5 0.6 s). Nothing sticks, but it reads as a fuzzy ball, not a clear-chunk shatter, and it lingers about 0.8 s over the goblins.
> 5. Rune scaling: PASS, modest. hit5 shows a visibly bigger, longer shard than hit2; the burst is bigger at 5 runes; long5 0.9 s a decent shatter cloud. At view 26 little awe: the shards are small and the charge frame (-0.5 s) is a tiny blue wisp.
> 6. Material, no beads: PASS. No evenly spaced beads; the bursts clear in about 1 s. Some risk: the clumped round puff at hit5 0.3 s hides the goblins for about 0.5 s.
>
> **Does it match?** Partly. The staggered, fast, rigid three-shard flight and the faceted shards match. The concept's larger clear javelins, its charge fan and its crisp shattering chunks and glitter are only partly delivered.
>
> **Biggest problem:** the hit burst: a round, bright white-blue cloud that reads as snow or foam and stamps on the target, rather than clear glassy chunks and glitter carried along the flight line.
>
> **Changes:** 1. Rebuild the burst as 8 to 14 individual translucent teal facet shards, random sizes, spin and gravity, flying forward; the core flash 1 or 2 frames; drop the soft white fill. 2. Bigger, more saturated shards at view 14 and 26 (about 1.5x length, deeper teal, a hard white rim). 3. A real charge: a three-crystal fan with a glint at the staff; at a full 5-rune release a short flash and a mist streak behind each shard.

The same biggest problem twice (the hit reads as a white fuzzy cluster, not clear chunks): the stall rule. The burst is shared by every mode, so switching to the runner-up wouldn't change it; instead Codex was asked once, as an advisor, for a different technique for the hit (below).

### The advisor (Codex `gpt-6.2-astra`, once, on the stall)

Given hit5, hit2, far3, close and the concept, asked for one different technique for the hit. Verbatim:

> **Break the painted javelin itself into three recognizable pieces.** For mode 1, use the same atlas cell and UVs as the incoming shard. Hand-place two diagonal cuts across its broadest painted section to make a blunt teal wedge, a shorter heel chip and a narrow splinter. Draw them as three independently moving, texture-mapped polygons. Give each exposed cut face a thin pale-aqua bevel. This needs one fixed cut pattern and the existing texture.
>
> - **Contact to 0.07 s.** On the contact frame, the pieces briefly fit together in the javelin’s orientation. The wedge kicks forward at about 12 u/s, the heel at 8 u/s and the splinter at 15 u/s. Send the heel a little to one side and the splinter to the other. By the next hit, 1/15 s later, the wedge should already be visible beyond the goblin’s silhouette.
> - **0.07 to 0.30 s.** Let the wedge turn broadside and fall, the heel drop more steeply, and the splinter tumble ahead. Give one cut edge a brief white glint as it turns toward the light. That puts the glitter *on moving ice*, with a visible chip on either side of the bright frame. At five runes, scale the pieces with the incoming javelin and carry the wedge farther. Keep three pieces per hit.
> - **At view 14.** Aim for the broadside wedge to show a teal face roughly half a goblin wide, with sandstone visible between it and the heel. The dark teal face gives it weight against the pale floor. Over a goblin, the aqua cut edge picks out its silhouette against dark clothing. Drop the hit flash, point light, puff, lump meshes and free-floating stars. White appears only along a moving fracture edge. The eye can follow a hard outline from contact into open space, which is what keeps the break from reading as snow.
>
> **Most likely failure:** the broad wedge turns edge-on just as it clears the goblin. At view 14 that reduces the most legible chunk to a white dash. Constrain its first quarter-turn so the player sees several pixels of uninterrupted teal face at the next hit.
>

The coordinator, at the same time: Ice already has an approved burst of clear glass chunks, the shatter in `fx/ice-bodies.ts` (`ice-11`/`ice-12`, kept: "looks great"): a javelin's hit could be a smaller version of it, thrown on along the flight, in the same material, with no white cloud; prefer reusing it, it's the look the user already kept. Round 3 took that (the user's kept look beats a new technique); the advisor's broken-javelin pieces stay the next option if the hit still fails.

**What the judges had been seeing:** rendering the hit with this effect's layers hidden (`--off missile.ice.pieces,missile.ice.chunks`) left a white-blue mist rising on the struck goblin: the **Chilled status** (`body-frost.ts`, `statuses.frost`), another, approved system. Much of "the round white-blue fuzzy cluster" both judges named was that. From round 3 the brief says so and the hit is also shown with it hidden (`-nochill`).

### Round 3

Changed: the burst rebuilt as the kept shatter's look made small and thrown on along the flight: chunks are now **lit meshes in the world scene in the Ice spikes' own `iceMaterial`** (the shatter's gem geometry; `5 + 2n` a hit, two big, three at five runes), most carried on in a narrow cone, landing, sliding to a stop, resting and melting; glassy chips (the shatter's teal-to-white diamonds) tumbling out and gone as they land; a little glitter hanging on along the line and twinkling out; the breath puff dropped; the two-frame glint and the faint light kept. This needed the hook's second change (below). Evidence `iv1r3-*`, `iv1r3-hit5-nochill`.

**The hook's second change** (outside the look's file): `MissileLook` got an optional `meshes?: THREE.Object3D` (lit meshes for the world scene), and `EarthFx.carry` adds it to `EarthFx.meshes` (which sits under the light root) when a look has one. Without it a carried look could only draw in the unlit effects scene, so the clear-ice material couldn't be reused.

Judge (fresh Claude, Sonnet), verbatim (shortened only where it repeats):

> **Grade: ok** (leaning weak-to-ok; the flight reads well, but the hits and the tiny javelins at view 14 hold it back).
>
> 1. Ice: PASS. close 0.2-0.3 s shows faceted teal-to-white glassy javelins with a bright rim and white glints. At view 14 (strip 0.2-0.4 s) they still read as pale-cyan crystal, but they are small. At view 26 (long5 0.1-0.3 s) they are thin pale-blue slivers and the glass quality is mostly lost. The hit chunks (hit5 0.6 s) read as ice/snow shatter, a bit white and snowy.
> 2. Visible javelins, three, staggered: PARTIAL, marked FAIL at view 26. At view 14 three distinct javelins are visible, staggered along one line, though small next to the goblins. At view 26 they are small blue streaks and the three are hard to tell apart. The middle one rides slightly high and off the line (strip 0.3 s).
> 3. Fast, straight, rigid; trail short and shed: PASS. Rigid arrowhead shapes with no hose back to the staff and only a small sparkle wake; a mild "paper plane" look, with wing-like side spikes.
> 4. Hits: PARTIAL, marked FAIL. hit2 0.13-0.3 s gives a small white cloud with a few chunks. hit5 0.18-0.6 s a bigger whitish-blue puff with scattered chunks. Even with chill hidden (hit5-nochill 0.3 s) a roundish white burst sits on the goblins. The carried-on flow is weak. The best part is the piercing run in five26 at 0.6-1.0 s, where chunks burst on past the goblins.
> 5. Runes: PARTIAL, marked FAIL. A modest growth from 2 to 5; at view 26 the charge is tiny and there is no awe; the long5 end burst a small scatter.
> 6. Material, no beads, goblins clear: PASS.
>
> **Matches?** Partly. The three staggered fast rigid javelins with a short shed trail match the motion line and panel 1's shape. They are much smaller and less glassy than the concept, the hit reads as a white puff and not "clear chunks and glitter", and the charge reads weakly.
>
> **Biggest problem:** the hits: a roundish white snow-puff stamp on the goblins, not clear chunks carried on along the flight. Closely behind, the javelins lose their glassy look and presence at views 14 and 26.
>
> **Changes:** 1. Directional shard fragments, clear teal-and-white faceted chunks, no white puff. 2. Javelins 1.5 to 2 times larger with a darker teal core and brighter rim; the three more separable, the middle one on the line. 3. A real charge (a three-crystal fan) and a bigger payoff at five.

(The middle shard's offset is the sim's 2° fan and its slightly different flight height is the record's; not changed. The same biggest problem a third time, after the advisor: no more tuning rounds after the next, per the stall rule; the final check decides.)

### Round 4 (the last)

Changed: the chips deep teal glass with a white cut edge (they were teal fading to bright white); the chunks larger (big 0.2 to 0.28 u, small 0.08 to 0.15 u, before rune scale); a little less glitter (`2 + n`) and fewer chips (`6 + 3n`); the javelins 1.25 times larger by default (knob `size`, so about 2.25 u long at 2 runes to 3.4 u at 5). Evidence `iv1r4-*`, `iv1r4-hit5-nochill`.

Final clips (`game/shots/fx/`, copied to `tools/spell-fx-review/vid/`): `cb19-ice-final-2-tap.mp4` (2 runes into the near goblins), `cb19-ice-final-5-tap.mp4` (5 runes), `cb19-ice-final-4-far.mp4` (4 runes into goblins 12 u away: the flight), `cb19-ice-final-5-long.mp4` (a full 5-rune charge on an empty floor at view 26: the charge, the long flight, the end).

### The final check (Codex `gpt-6.2-astra`, text only, frames attached), on round 4

Verbatim:

> **Grade — ok. Match to the user’s description and concept — partly.** The speed, staggered launch and harder five-rune hit come through. The biggest problem is the flight silhouette. Each javelin has a broad, forked tail that overlaps the next point. At the game camera, the volley briefly reads as one serrated dart. Image 9’s top-left concept gives each javelin a slim teal body you can follow from heel to tip.
>
> 1. **Ice material — pass.** At view 14, the teal faces and sharp white edges catch the light as the shards cross the floor (image 1, 0.2664 s). The same color break survives at view 26 (image 8, 0.45 s), though the dark outline makes the ice look flatter there.
> 2. **Three visible, staggered javelins — fail.** Three tips are countable late in open flight (image 1, 0.3996 s). On the near throw, the broad tails still overlap when the first tip reaches the goblin (image 4, 0.13 s). At view 26 I can follow the volley, but picking out three bodies takes a deliberate count (image 8, 0.30 s).
> 3. **Fast, straight, rigid flight and a short shed trail — pass.** Across image 1, 0.2331–0.3663 s, the points advance on nearly straight tracks and hold their shape. A gap opens behind the last shard, with only a few glints hanging back toward the staff.
> 4. **Clear chunks and glitter on impact — fail on material readability.** With Chilled hidden, the first contact still reads as a snowy white clump at game scale (image 5, 0.13–0.30 s). The *aftermath* reads as broken ice. By 1.1 s, angular chips and glitter have carried forward past the goblin, with no embedded javelin or round stamp. The close view resolves individual facets even during the burst (image 10, 0.30 s).
> 5. **Rune upgrade and five-rune impact — pass.** At 0.10 s the five-rune head has broad faces where the two-rune head is a sliver. By 0.60 s its hit throws a visibly fuller spray of chips (images 3 and 4). The charged volley piercing through the group gives five its strongest moment (image 7, 0.30–0.60 s).
> 6. **Material breakup, spacing and target visibility — pass.** In image 5, 0.60–1.1 s, chips of different sizes scatter unevenly. The struck goblin is briefly obscured, then its silhouette reappears as the fragments carry past it.
>
> I’d try two changes. First, narrow the forked heel and carry one deep-teal facet farther toward the tip. That should separate the three silhouettes without changing their launch timing or fan. Second, concentrate the impact white on the edges of a few larger, pale-teal chips and reduce the overlapping white fill at first contact. The forward scatter already gives those chips somewhere convincing to go.
>

### After the check

Took its first suggestion, the only change after it: the painted javelin is drawn **no longer than 2.1 u** (the gap between two shards of a volley is 32 u/s × 4 ticks = 2.13 u), so the three never overlap into one serrated dart; its width follows the drawn length (`full × 0.33`, a little more with runes), and the forked heel fades over the back 45% instead of 30%, so each reads as a slim body with a point. More runes now show in the burst and the javelin's width rather than its length past 2.1 u. The final sheets `iv1f-strip`, `iv1f-hit5`, `iv1f-five26` show three separate javelins with gaps between them at view 14 and three distinct teal points at view 26. The final clips were re-rendered on this build.

### Final state

- File `game/packages/client/src/view3d/fx/missile-ice.ts`, knob `3d.missile.ice.mode`, default 1 (the painted shard javelin); 0 the faceted mesh javelin with breath mist, 2 the flat arrowhead with a vapour ribbon. Other knobs: `size` 1.25, `trail`, `burst`, `light`.
- Clips in `tools/spell-fx-review/vid/`: `cb19-ice-final-2-tap.mp4`, `cb19-ice-final-5-tap.mp4`, `cb19-ice-final-4-far.mp4`, `cb19-ice-final-5-long.mp4`; candidates `cb19-ice-m0-cand.mp4`, `cb19-ice-m1-cand.mp4`, `cb19-ice-m2-cand.mp4`.

### Open issues

1. **The first frames of a hit still read whitish at the game camera** (0.13 to 0.3 s), mostly where the chunks and chips overlap on the goblin; the aftermath reads as broken ice. Codex's second suggestion, not done: put the white only on the edges of a few larger pale-teal chips and cut the overlapping white fill at first contact. Next after that: the advisor's broken-javelin pieces.
2. **Five runes lack awe at view 26:** the charge (three crystals at the staff) is small, and the end of a long flight is a small scatter. A bigger charge fan and a bigger end burst at five would help.
3. **The middle shard rides slightly off the line** (the sim's 2° fan and its flight height); left as the sim gives it.
4. The concept (panel 1) is Claude's pick; the user has not confirmed it (db `answers/combo-16-ice-concept` doesn't exist yet).
## The user's review (2026-12-03): the Shard stream's own shards

The user, verbatim (relayed by the coordinator): "Seems good. But lets reuse the shards from the pure ice version? I guess this could be a version that's a single burst of ice that travels in a straight line. But they should have the same trail and effects as the pure version."

**Built (mode 3, the new default of `3d.missile.ice.mode`):** the volley is drawn by the Shard stream's own code, not by a copy of it:
- `IceStreamFx` (`fx/ice-stream.ts`) has a new `alsoDraws(w, j)`: other missiles it draws as stream shards.
- `spells3d.ts` sets `alsoDraws` to "the volley look is in mode 3 and `rockKey(w, j) === ICE_VOLLEY`". So each of the volley's three shards gets the stream's painted shard, its breath puffs and diamond dust, and its end burst of splinters and a puff, all at the stream's size and with the stream's knobs (`3d.ice.stream`, `3d.ice.mist`).
- `IceVolley` in mode 3 draws only the charge: its three crystals at the staff, shrunk to 0.4 of the javelin size to match the small shards.
- Modes 0 to 2 (the javelins and the shatter-chunk hit) stay behind the knob; that costs nothing.

The pure stream is unchanged: `alsoDraws` only adds missiles of type 1, and type-2 shards take the same path as before.

Evidence: `iv3-*`, next to `iv3-stream-ref` (`ice,ice/force`).

### Judging the stream version (fresh Claude judges, Sonnet, checklist "same shards, trail and hit as the Shard stream", next to `iv3-stream-ref`)

**First build (`iv3-*`):** graded ok.
- Same shards and same hit: pass.
- The straight single burst: pass.
- The trail and the shards' visibility: partial.
- Biggest problem: "the trail and breath mist are much weaker than the stream's at game-camera scale … the shards fly through almost nothing."

The cause: the stream's corridor of mist comes from 2 to 10 lanes of shards, while the volley has three that live about 0.1 s.

**Change:** a volley shard leaves a second footstep (a puff and a crystal) half a tick back, at 32 u/s about 0.53 u per tick.

**Second build (`iv3b-*`):** graded weak.
- Biggest problem: "legibility. The shards are too small and thin to see for their ~0.1 s flight. The trail is a smeared band, not discrete puffs with twinkling dust."
- The cause of the small shards: the stream grows each shard out of the air over 0.1 s, and a volley shard hits a near goblin at about 0.1 s, so it was drawn small for most of its flight.

**Changes:**
- A volley shard leaves at full size: its age is offset by the grow time in `IceStreamFx.update`. The stream's own shards are untouched.
- The fill puff is back at the stream's size (1, not 1.15), so the trail is less of a band.
- A second diamond-dust crystal per tick, spread a little wider.

Evidence `iv3c-*`.

**Third build (`iv3c-*`), the final one:**
- The shards are the stream's own size from the moment they leave.
- The breath trail lingers along the straight line, with diamond dust in it.
- Each shard's end is the stream's burst of splinters and a puff.

It was not judged again after these last changes.

The final clips were re-rendered on this build under the same names in `tools/spell-fx-review/vid/`: `cb19-ice-final-2-tap.mp4`, `cb19-ice-final-5-tap.mp4`, `cb19-ice-final-4-far.mp4` and `cb19-ice-final-5-long.mp4`.

**Open issues (the stream version):**
1. At view 26 the stream-sized shards are small specks. That is also true of the stream itself, so it was left as it is.
2. A straight line of puffs merges into one band more than the stream's lanes do, because the stream has many crossing lanes and the volley has one line.
3. With three hits on near goblins the end puffs overlap for about 0.3 s.
4. Five runes add no awe beyond the charge: the stream's shards don't grow with runes, and neither do the volley's.


## The user's second review (2026-12-03): a burst, not one shard

The user, verbatim: "Ice looks good except it looks like its just one shard now instead of a burst of shards."

**Cause.** The view drew each of the sim's missiles as one stream shard, and the sim's volley is three missiles in single file. In `effects.ts` `fireSpell`, the three leave 4 ticks apart (`iceShardGap`) at 32 u/s, with a fan of only ±0.006 turns (about 2°). That makes them 2.13 u apart on nearly one line, so at any moment the game camera sees one small stream shard every 2 u, one after another. On a near goblin, about 4 u away, the first one hits at about 0.12 s, before the third has left, so at most one or two are in flight at once. The sim's hit radius is 0.16 + 0.04 a rune (0.24 u at 2 runes, 0.36 u at 5). The sim was not changed.

**The fix (in the view, `fx/ice-stream.ts`):**
- Each volley missile is drawn as a small burst of stream shards. There are 3 at 2 runes, 4 at 3 runes and 5 at 4 or 5 runes (`volleyShards`).
- `volleyOffset` places each shard:
  - The lead shard sits on the missile.
  - The others are spread across the line inside the hit radius (one band each, jittered), so nobody looks hit who isn't.
  - Back along the line they sit 0.25 to 1.45 u behind (one band each, in an order rotated per missile, so the burst never forms a diagonal row).
  - Up and down they spread about ±0.3 u. This is free, because the sim decides hits on the floor plane.
  - Each shard is turned up to about ±6°.
- Every shard is the stream's sprite at the stream's size, at full size from launch, as before.
- Where a missile ends, each other shard in its burst adds the stream's splinter burst at its own spot.
- The trail is unchanged: the same breath puffs and diamond dust per missile.
- The pure Shard stream is untouched: only `alsoDraws` missiles, which are not type 2, take the new path.
- A first try that kept the shards within 0.7 u along and ±0.15 r up overlapped into one jagged shard per missile (`iv5-*`). Spreading them further back and higher made them separate.

**Judge** (fresh Sonnet, on `iv6-*` beside PREV `iv3c-*` and the stream `iv6-stream-ref`): **good**.
1. Burst, not one: pass. "iv6-strip3 (0.2-0.4 s)... show 5-7 separate shards spread over the line"; at view 26 "the shards are tiny specks, readable only as a loose cluster in a mist streak. Still reads as a group, not one shard."
2. Irregular: pass. "uneven offsets across the line, uneven spacing and varied angles... No grid or row."
3. Same as the stream: pass, with a caveat. "The sprite looks the same, and the mist plus twinkling dust appear"; "the hit splinters and puff match". The volley shards look "slightly smaller and thinner than the stream's".
4. Runes: pass. "Strip2 has about 4-5 shards, strip3 about 5-7, strip5 about 8-9."
5. Honest hits: pass. "the shards stop at the front goblin and burst there... No shard passes beside or through the other goblins."
6. Versus PREV: "mostly unchanged... The splinter burst now looks a little bigger and busier, because every shard bursts."

Biggest remaining problem: "scale. The shards are tiny and thin... the far camera view is faint" (as before, and as with the stream itself). It also noted a white wedge near the staff at 0.05 s (the first shard leaving, seen end-on).

Evidence (`game/shots/fx/`): `iv6-strip2`, `-strip3` and `-strip5` (with `-zoom`, the 0.4 s frame doubled), `iv6-hit2-nochill`, `iv6-hit5-nochill`, `iv6-long5` and `iv6-stream-ref`. The PREV clips are kept as `prev-cb19-ice-final-*`. The four final clips were re-rendered on this build, under the same names.
