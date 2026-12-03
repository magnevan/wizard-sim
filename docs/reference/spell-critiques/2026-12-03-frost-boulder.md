# The Frost boulder, round combo-16 phase 1 (2026-12-03)

Recipe `earth,cold/force` (also `earth,cold,cold/force` and `earth,cold,cold,cold,cold/force`): Earth's missile carrying Cold. Under rule set C the carried element sets the look and the carrier gives the shape: a packed snowball, not a rock with frost on it ([second element dominates](../../decisions/design/2026-12-01-second-element-dominates.md)). File `game/packages/client/src/view3d/fx/missile-frost.ts` (class `FrostBoulder`, registered with `EarthFx.carry(EL.cold, …)` in `view3d/spells3d.ts`; the hook is `fx/missile-look.ts`). The structure knob is `3d.missile.frost.mode` (0, 1, 2). Built the same way as [the Fireball](2026-12-02-fireball.md).

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop): Codex (`gpt-6.2-astra`, text only, the frames attached) for the phase-1 judge of the three candidates and the final check, a fresh Claude subagent for each round's judge.

## The concept and the motion line

The pick (by Claude, pending the user's look): [`missile-frost-1.jpg`](../spell-concepts/missiles/missile-frost-1.jpg), panel 1: a packed snowball, white with blue-grey shading, shedding powder snow that streams back into a tapering trail low over the floor; the bottom row's charge (a small snowball forming at the staff), hit (the ball bursting into chunks of packed snow on the first goblin while the frost puff washes on past it) and aftermath (a low sinking frost haze). Runners-up: panel 2 (a swirling cyan mist orb) and panel 3 (a shaded snow ball with streaks).

Motion line: a heavy packed snowball flying dead straight and fast, tumbling slowly, shedding fine powder that hangs and sinks behind it in a tapering trail; on the hit the ball breaks into chunks and powder and the puff rolls on along the flight line for about its radius, sinking and spreading low, then thins over about a second.

## The user's words

- 2D era: "The snowball is good"; its impact threw shards where a frost puff that slows was expected ("shards only with Water"); its frost cloud sat on the impact, which broke its momentum: it should wash on the way the ball went. ([spray-vfx](../../explorations/2026-11-10-spray-vfx.md))
- On missiles (the Fireball's list): the trail should start large and shrink ("the classic tail"); "it moves but doesn't feel like it's flying... needs a trail"; "the trajectory should be straighter".
- The Cold ring: "I'm imagining something more like a blast wave eminating from the character, but the contents is in frost… like how you'd imagine a blast wave in a snowly landscape"; "There's too little effect happening". Frost: "the vibe is good", "a bit intense". The spray and fog read "a little flat and white" (open).
- Ice is a different element: no clear glassy shards here (that's Ice), no rising steam.
- On materials: "each flame particle looked too round and distinct"; not "a very obvious cluster of opaque sprites". On the process: "what works in motion is very different than what works in a still image".

## The spec

- **Job:** a heavy cold projectile you can dodge: who threw it, where it's going, and where the chilling puff will lie.
- **Silhouette:** a white packed ball with a powder trail as wide as the ball where it leaves it, tapering to nothing behind, low and dead straight.
- **Leading element:** Earth's missile gives the shape (a straight, fast, heavy ball the size of the sim's rock, `rockRadius(n)`); Cold gives all of the material. No stone, no glassy ice.
- **Movement:** fast and straight (12 to 20 u/s), the ball tumbling slowly; the powder hangs where the ball passed and sinks, never rises. On the hit the puff rolls ON along the flight line, sinks to the floor and spreads low.
- **Colour:** Cold's card (`spell-look.md` ## Cold): white lit, pale blue mid, blue-grey shade, a dark steel line at the ball's silhouette for contrast on the pale warm floor. Light pale ice blue (`0x8fd4ff`), only on the hit.
- **Timing:** charge (a snowball forming at the staff, powder drawn in), flight, impact (the ball breaks into chunks thrown on, about 0.5 s), the puff rolling on over about 0.3 s, then thinning over about a second; flakes settling.
- **Size from the sim:** the puff covers the sim's disc (`effects.ts` `frostPuff`: radius `SHAPES.frostPuff` 1.4 u + 0.3 per extra Cold rune, centred half its radius ahead of where the flight ended).
- **Runes:** 2 a fist-sized snowball and a short trail; 5 a big boulder of snow, a longer, thicker trail, a puff 2.3 u in radius, a small jolt on the hit.
- **Not:** a rock with frost on it; ice shards; a round stamp on the impact; a flat white blob; rising steam; the Chilled status (body-frost.ts draws it).

**The checklist** (pass/fail per version):

1. Reads as COLD (snow, frost, freezing powder) first, not stone, not ice, at view 14 and 26.
2. Powder trail starts at the ball's width and tapers, sinks, never rises.
3. Dead straight, fast, flying (1/30 s strip).
4. The puff washes on along the flight line, sized and placed like the sim's disc, low and sinking; no round stamp at the impact.
5. More runes look like an upgrade (a bigger ball, a bigger puff); 5 gives awe.
6. Material, not objects; reads on the pale warm floor (a dark steel line or blue-grey shading for contrast, not a flat white blob).

## The candidates

All three share the record hook, the sizes (the ball at the sim rock's radius; the trail `(1.3 + 0.4 n)` u at 16 u/s, scaled by speed and cut to the distance flown; the puff the sim's disc), chunks of packed snow on the hit (7 + 2n toon meshes thrown on the way it flew in a ±0.8 rad cone, arcing down, sliding to a stop, crumbling away in 0.45 to 0.8 s; 4 + n knocked off a body a charged ball goes through), a few flakes settling over the puff, a pale light on the puff and a small jolt from three runes.

- **Mode 0, toon snowball in ray-marched powder:** the ball is a lumpy icosphere (its lumps from noise in the vertex shader) in flat facets of three stepped tones (white, pale blue, blue-grey by the sun) with a dark steel line at its silhouette, tumbling forward about a turn per five of its widths. Behind it one ray-marched volume per ball (as the Fireball's gas comet, in snow): the trail as wide as the ball where it leaves it, tapering, its noise fixed in the world so it hangs where the ball passed, sinking with the time since; after the hit the puff, an ellipsoid that rolls on along the line (to half the disc's radius ahead), sinks to the floor, spreads over the disc and thins into wisps; a burst carried on past a body a charged ball pierces. The mist is shaded by a probe toward the sun (more of it sunward: blue-grey shade) and its noise, in the same three tones. Charging: the ball grows at the staff inside a ring of powder spiralling in.
- **Mode 1, all ray-marched snow:** no mesh: the head is the densest part of the same volume, a packed core (opaque, lit as a ball, with lumps turning with the tumble and the steel line) in a teardrop shell of powder streaking back round it into the trail, so ball, trail and puff are one material.
- **Mode 2, toon snowball shedding painted mist:** mode 0's ball, with the Frost spray's painted mist (the smoke flipbook `fire-smokeburn.png` in cold tones, white where thick, blue-grey in its shade) as the trail: puffs born on the ball, keeping a tenth of its speed, sinking, as wide as the ball and shrinking; the puff 18 + 6 × Cold puffs thrown on down the line, slowing, sinking and settling over the disc (more toward its front); a burst of them carried on past a pierced body.

Before judging, after a first look: the ball first drew in the opaque pass, before the volume, which then painted over half of it (it now draws among the effects by its order, writing its own depth); the mist's shading was turned down from nearly all white (its light level centred lower, its noise weighted more, the mid tone darker); mode 1's head was first a hard ball like mode 0's mesh (it got its teardrop shell so the structure differs in the frame); mode 2's trail first reached back to the staff (its puffs' life cut to `0.16 + 0.03 n` s).

Evidence (`game/shots/fx/`): `fz<m>-strip`, `-hit`, `-pierce`, `-miss`, `-five`, `-five26`, `-one26`, `-close` (PNG), and a clip per candidate `fz<m>-cand.mp4` (a quick three-rune throw on a goblin).

## Phase 1: the three candidates judged (Codex `gpt-6.2-astra`; blind as X = mode 2, Y = mode 0, Z = mode 1)

Given the frames above, the concept, the Frost spray and Frost ring as the accepted references, the sim facts, the user's words and the checklist. Verbatim:

> | Checklist | X — **ok** | Y — **weak** | Z — **weak** |
> |---|---|---|---|
> | 1. Cold first at 14 and 26 | **Pass.** The blue-grey powder makes the whole projectile read as snow at both distances, though the ball itself looks stony up close. (*strip* 0.267 s, *five26* 0.7 s) | **Fail.** The broad, angular faces suggest a white rock. At game distance the smooth white tail gives little indication of powder. (*strip* 0.267 s, *five26* 0.7 s) | **Fail.** The soft head and tail merge into a white cloud. At game distance the packed center disappears. (*strip* 0.267 s, *five26* 0.7 s) |
> | 2. Full-width, tapering, sinking powder trail | **Pass.** The wake fills the back of the ball and breaks into a narrower, slightly lower fringe. The settling is subtle. (*close* 0.183–0.25 s) | **Fail.** The tail pinches to a point, but it starts well inside the ball’s width and stays at staff height. (*close* 0.183–0.25 s) | **Fail.** The whole silhouette tapers, but the powder hugs the head. Little hangs or settles behind it. (*close* 0.183–0.25 s) |
> | 3. Straight, fast flight | **Pass.** The leading edge advances evenly along one line every 1/30 s, with enough wake to sell speed. (*strip* 0.1–0.333 s) | **Pass.** The crisp nose is easy to track as it covers even gaps on a straight path. (*strip* 0.1–0.333 s) | **Pass.** The rounded front advances evenly on a straight line. The soft silhouette weakens the sense of weight. (*strip* 0.1–0.333 s) |
> | 4. Low puff washing forward over the disc | **Fail.** The center does move ahead and the haze fades low over the floor. The dense phase expands into a round mound, so the forward wash is hard to see. (*miss* 1.3–2.2 s) | **Fail.** The puff spreads ahead of the endpoint, but its bright center balloons in place visually. There’s little sense of a low leading edge rolling onward. (*miss* 1.3–1.8 s) | **Fail.** The chunks mark the endpoint, but the powder gathers around them in a bright, roughly circular patch before fading. (*miss* 1.3–2.2 s) |
> | 5. Rune upgrade and five-rune awe | **Fail.** The five-rune ball is clearly bigger, but its puff still looks modest beside the goblin group. (*one26* 0.2/0.6 s, *five26* 0.2/0.45 s) | **Fail.** Five gives the charge and ball more presence. The larger impact mostly adds white coverage, with little extra sense of force. (*one26* 0.2/0.6 s, *five26* −0.4/0.2/0.45 s) | **Fail.** Five makes a bigger moving cloud, but the head loses definition as it crosses the group. The impact has little more weight. (*one26* 0.2/0.6 s, *five26* 0.2–0.45 s) |
> | 6. Convincing material and floor contrast | **Fail.** Blue-grey shadow separates the powder from sandstone, but the ball has large planar facets and the thick wake resolves into overlapping round puffs. (*close* 0.217/0.55 s) | **Fail.** The ball has hard polygonal patches, while the trail and burst have broad areas of nearly featureless white. (*close* 0.217/0.8 s) | **Fail.** The cool underside gives some contrast, but the broad white face has too little texture to suggest compressed snow. (*close* 0.15–0.25 s) |
> 
> **X — Partly matches.** The flight conveys a heavy projectile shedding snow. Its biggest problem is the faceted head. The wake does most of the work of identifying the material.
> 
> **Y — Partly matches.** The forming ball and straight throw are clear. Its biggest problem is the smooth white tail, which makes the ball look propelled by a jet.
> 
> **Z — No.** The speed and direction are right, but its biggest problem is that the powder hides the ball. A passing cloud is the dominant impression even before impact.
> 
> **Refine X.** Its attached wake, loose trailing powder and blue-grey aftermath carry the concept through flight and impact. Start with the head: give it an uneven packed-snow surface while preserving a firm leading edge. Then put the densest impact powder in a low front that travels beyond the breakup point.
> 
> **Y is the runner-up.** Its charge is easier to read at the game camera. At *five26*, −0.4 s, the curl draws the eye to the forming ball at the staff. X could borrow that gathering motion with a thinner, broken ribbon of powder.
**Winner: mode 2** (the knob's default). Runner-up for the stall rule: mode 0 (its ray-marched powder and puff, and its charge curl).

## Refining mode 2

### Round 1

Changed (the phase-1 judge's asks): the ball's surface uneven packed snow (a finer icosphere, 720 faces, with a third, finer octave of lumps, so the flat facets break into clods instead of reading as a cut stone); the puff front-loaded: most of its puffs settle in a low front over the disc's far half and keep drifting on slowly after they spread, a thin tail behind, narrower across toward the back, so it reads as a wash, not a mound; the charge borrows mode 0's curl (the volume's ring of powder spiralling in to the ball forming at the staff) in every mode. Evidence `fz2r1-*`.

Judge (fresh Claude), verbatim:

> **Grade: weak**
>
> **Checklist**
> 1. **Cold first: partial pass.** At view 7 (close, t 0.15–0.25) it reads as a packed snowball with faceted chunks, not stone or ice. At 14 and 26 (strip, one26) it shrinks to a flat white capsule that could be a cloud or a soap bubble. It has almost none of the blue-grey shading or powder sparkle in the concept.
> 2. **Trail tapers and sinks: fail.** In close t 0.15–0.25 the trail is a tube as wide as the ball, running from the staff, then fading. It doesn't start large and shrink, and there's no loose powder hanging or sinking. In strip t 0.267–0.333 the tail thins only at its very end. It's attached to the staff like a hose rather than shed by the ball.
> 3. **Straight, fast, flying: pass.** In strip it moves an even step each frame on a dead-straight line at staff height, and the pierce run (t 0.45–1.0) carries on cleanly.
> 4. **Puff washes on along the flight line: fail.** In hit t 0.46–0.8 the puff is a white mound centred on the first goblin, and by 0.8 it spreads back toward the caster, not forward. In miss t 1.5 it is a round heap stamped at the end point, and at 1.8 a round blue patch. Nothing rolls on for about its radius.
> 5. **More runes look like an upgrade: fail.** five t 0.2 is only slightly bigger than the 3-rune ball. The five hit (t 0.45–0.7) is a modest haze, and at five26 it's barely visible: no awe. The 5-rune charge (t −0.4) is a flat white disc on the floor, which reads as a decal, not a snowball forming. one26 is a tiny streak with a puff you can hardly see.
> 6. **Material and contrast: fail.** It's flat opaque white on pale sand with no dark rim or blue-grey core, so it reads as a white blob. The hit chunks (close t 0.55) are small, distinct, round bits.
>
> **Does it match what the user described?** Partly. The ball's shape and the straight, fast flight are right. The tapering powder tail, the forward-washing puff and the scaling with runes all miss what the user asked for.
>
> **Single biggest problem:** The impact puff is a round stamp centred on the body (and drifts back toward the caster), which is the exact 2D-era complaint: "its frost cloud sat on the impact" and broke the momentum.
>
> **Changes that would most raise the grade**
> 1. **Rebuild the puff as a moving front.** Spawn it at the impact with the ball's velocity, push it forward along the flight line about one radius (it should end centred half a radius ahead, like the sim's disc), and keep it low, spreading and sinking, fading over about a second. Let the ball break into a few larger packed-snow chunks, plus powder that keeps forward momentum. Borrow the dragged, streaked edge of the accepted Frost ring so it reads as "a blast wave in a snowy landscape".
> 2. **Replace the hose trail with powder shed by the ball.** Emit it from the ball's surface: widest right behind the ball, tapering, each puff slowing, sinking toward the floor and thinning over about 0.3–0.5 s. Use soft, uneven, semi-transparent wisps, not a solid tube, and detach the trail from the staff.
> 3. **Add contrast, and scale with runes properly.** Give the ball blue-grey shading and a darker rim or outline so it holds up at view 26. Make the 5-rune version clearly bigger, with a denser and longer trail and a puff that is visibly larger and reaches further. Replace the flat floor disc at the 5-rune charge with a snowball packing together at the staff.

(A different judge and model from phase 1's, so "weak" here against "ok" there is not a regression measure. The judge read the hit's back half as drifting toward the caster: round 1's puff did spread to -0.35 of its radius behind the break.)

### Round 2

Changed (round 1's asks): the puff's puffs all leave the break with the ball's momentum and run on down the line (none behind the break; they end over the disc, its far half densest, and keep drifting on at 0.4 u/s, low), drawn out along the line while moving fast (streaked, up to 2.6 times as long) and rounder as they settle; the trail shed off the ball's surface, drifting out from the line as it slows, sinking faster, shrinking harder (`0.95 (1 - q)^1.2 + 0.08` of R) and thinning; the ball's shading darker (lit only facing the sun closely, a deeper mid tone, a wider, darker steel rim); the charge's ring a thin broken spiral standing a little, not a flat disc.

Verdict (a fresh Claude judge, same prompt as round 1):

> **Grade: weak.** The flight is close to right. The impact and the upgrade are not.
>
> **Checklist**
> 1. **Reads as Cold first: PASS (barely).** At view 14 the ball reads as a white snowball (strip t=0.1–0.333). At view 7 (close t=0.15–0.25) it is a hard, faceted, low-poly white-blue shell. That reads as an ice or quartz rock more than packed snow. At view 26 (one26 t=0.1–0.3) it is only a tiny white dash.
> 2. **Powder trail starts at ball width, tapers, sinks: FAIL.** The trail starts at about ball width (close t=0.183), then runs back as an even soft tube and simply fades. It does not taper the way the concept tail does. It is short at 3 runes (about 2 ball-lengths), and there is no hanging or sinking powder left behind. In one26 it is almost invisible.
> 3. **Dead straight, fast, flying: PASS.** Spacing in strip is even and the path is dead straight. Pierce t=0.45–0.7 carries on cleanly.
> 4. **Puff washes on along the flight line: FAIL.** In miss t=1.5–1.8 the puff is a compact round mound at the end point, with a few cube chunks popping up. That is exactly the "stamp" the user rejected. In hit t=0.46–0.8 the haze clings to the goblins and hardly moves past them. Nowhere does the haze roll forward about one radius and spread low.
> 5. **More runes look like an upgrade, 5 gives awe: FAIL.** At 5 runes the ball is bigger and the charge ring is nice (five t=-0.4). But the puff at five t=0.45 is about the same small haze, and it is gone by t=1.0. five26 t=0.45 reads as a smudge. There is no awe.
> 6. **Material, not objects; reads on the floor: FAIL.** The impact chunks are separate opaque white cubes (close t=0.4–0.55, miss t=1.5): objects, not material. The trail and the puff are flat white on pale sand, with almost no blue-grey body or dark edge. The ball's faceting gives contrast but the wrong material.
>
> **Matches what the user described? Partly.** The thrown, straight, fast snowball is there. The washing frost puff, the classic large-to-small tail and "enough effect happening" are not.
>
> **Biggest problem:** the impact is a small round puff stamped at the hit point that fades out fast. The user explicitly asked for a frost cloud that keeps the ball's momentum and washes on along the flight line, like the concept's hit and aftermath panels.
>
> **Changes that would most raise the grade**
> 1. **Rebuild the impact as a directional wash.** Spawn the haze as a forward-moving low sheet, an elongated teardrop along the flight direction. Give it an initial velocity of about the ball's speed that decays over about 0.3 s, so it travels roughly one puff radius past the hit and settles onto the disc the sim places half a radius ahead. Then spread it flat, add blue-grey density in the core, and thin it over about 1 s. Scale its size and duration clearly with Cold runes; at 5 runes it should swallow the goblin group the way the concept's hit panel does.
> 2. **Make the trail a true tapering tail.** Make it full ball width at the ball and narrowing to a point over 4–6 ball-lengths. Leave the fine powder behind in world space so it hangs and sinks to the floor and visibly lags the ball. Give it blue-grey shading so it shows on the sand at view 26.
> 3. **Soften the ball and the chunks into packed snow.** Use a rounded, lumpy snow surface with soft blue-grey ambient shading instead of hard facets. Make the burst irregular clumps that crumble into powder within about 0.2 s, rather than lasting cubes.

**Stall rule.** Round 2's biggest problem is round 1's again (the puff a round stamp at the hit), so mode 2 gets no more tuning: the structure switches. The runner-up, mode 0, owns the ray-marched puff the switch needs; its own ball and trail were weaker than mode 2's (phase 1). So the new structure, mode 3, keeps mode 2's toon ball, its shed mist trail and its chunks, and draws the hit with mode 0's ray-marched volume, rebuilt as a different shape: not a cloud that grows from the break, but a front.

### Round 3 (mode 3: a new structure)

The hit as a rolling front of powder, like a blast wave seen in a snowy landscape: a crescent wall across the flight line (only its forward arc, never a ring round the break), billowing, leaning forward at the top, rushing on from the break (fast, then slowing: its reach `1.4 Rp (1 - e^(-i/0.2)) + 0.25 i`, so it ends past the disc's far edge, the disc's whole width across) and sinking as it slows, with a low haze laid behind it over the ground it passed (an oval from just behind the break to the front) and a quarter-second burst of powder at the break itself, carried on. The noise inside it rides along with the front. Everything thins out by 1.35 s. The painted mist puffs are the trail only (shorter lives, 0.3–0.6 s); a charged ball's pierce bursts are the volume's. The ball, chunks and charge are mode 2's. The knob now runs 0..3, default 3.

Verdict (a fresh Claude judge, same prompt):

> **Grade: ok** (good ball and trail in flight; weak puff and 5-rune scaling)
>
> **Checklist**
> 1. Cold first: PASS. close t=0.15-0.25 and pierce t=0.1 read as a white-blue packed snowball with powder. At view 26 (five26, one26) it is small but still reads as snow.
> 2. Trail: PASS, with a caveat. The trail sinks and doesn't rise. In close and strip it starts at about the ball's width and tapers. In strip t=0.1 to 0.333 it is short and stubby, and at view 14 it is a thin smear with no hanging powder. The concept's long, streaming tail is missing.
> 3. Straight and fast: PASS. strip shows a clean straight line at constant spacing, and miss and pierce are straight too. The ball reads as flying, though it barely tumbles at this scale.
> 4. Puff washes on: FAIL (partly). In hit t=0.38-0.6 and close t=0.4-0.55 the puff is a compact, roundish cloud sitting on the goblins, not a wash rolling past along the flight line. In miss t=1.5-1.8 it is a small blob that looks stamped. It also thins to almost nothing by about 1.35 s, and the concept's long low haze is never there.
> 5. Rune scaling: FAIL (partly). five and five26 show a bigger ball, but the puff barely grows (five t=0.45). Nothing gives awe at 5. one26 shows the 3-rune hit as a tiny puff.
> 6. Material: PASS. The blue-grey facets give the ball contrast on the warm floor. The puff is a soft white blob with weak edges and little contrast (miss t=1.8 looks faint and flat). The ball itself is a bit lumpy and faceted, close to a rock or ice chunk.
>
> **Match to the user's words: partly.** The flying ball, the trail and the straight line match. The hit does not match "puff washes on past the goblin". It also lacks the concept's burst of snow chunks, and the user's "too little effect" complaint still applies at the game camera.
>
> **Biggest problem:** the impact. It is a short-lived round cloud centred on the target. It doesn't read as a wide, low frost wash travelling along the flight line.
>
> **Changes**
> 1. Rebuild the puff as an elongated wash. Spawn mist sheets low (about 0.2-0.5 u) and stretch them along the flight direction over the sim's disc, centred half a radius ahead. Let them roll forward and sink over about 1 s, with a long soft fade, reusing the accepted frost-spray and ring mist look.
> 2. Add a visible impact burst of 6-10 packed-snow chunks with blue-grey shading. They fly out and drop, and the ball breaks on the first body.
> 3. Make the trail start at the ball's width and lengthen it (about 3-4 ball widths). Add powder flecks that hang and sink, and a faint streak so it holds up at view 26. Scale puff opacity, size and trail with runes, and give 5 runes a bigger ball, a thicker trail and a broader wash.

A gain (weak to ok) on a new structure: not a stall, though the biggest problem is still the puff.

### Round 4 (mode 3)

Changed (round 3's asks 1 and 3): the wash made long and lasting. The front runs further (`1.8 Rp (1 - e^(-i/0.22)) + 0.3 i`, past the disc's far edge) and the low haze behind it is an oval long along the line and narrower across (half-width `Rp (0.5 + 0.25 s)`, widening as it settles), from half a radius behind the break to the front, taller and thicker with more Cold runes. Its edge is soft and torn by noise streaked along the line (wash lines), and it thins out over 0.7–2.3 s (the wall is gone by 1.2 s; the effect lives 2.4 s). The trail lives 50% longer (`0.24 + 0.05 n` s). A new evidence sheet, fivetap (5 runes, a quick throw at view 14), shows the 5-rune wash: the charged five pierces and its wash lands out of frame. (Ask 2, chunks: mode 3 already throws `7 + 2n` blue-grey packed-snow chunks at the hit.)

Verdict (a fresh Claude judge, same prompt):

> **Grade: ok** (upper end of ok, not yet good)
>
> Checklist
> 1. Cold first: PASS. White, blue-grey faceted ball plus white powder reads as snow at view 14 (strip) and view 26 (five26 t=0.1-0.7). Slightly faceted or ice-like up close (close t=0.15-0.25 looks low-poly, a bit crystalline).
> 2. Trail: PASS, with a caveat. close t=0.25 and strip t=0.3 show a trail starting at the ball's width, tapering toward the staff, low and not rising. It is short and faint at view 26 (one26), and it has a brownish gap near the staff (close t=0.25, strip t=0.267).
> 3. Straight, fast, flying: PASS. strip frames are collinear and evenly spaced. Charged throws (pierce t=0.2-0.7, five26 t=0.7-1.0) look fast.
> 4. Puff washes on along the flight line: PARTIAL FAIL. hit t=0.38-0.6 and fivetap t=0.35-0.6 show a bright white mass hugging the goblins, more a stamp at the impact than a wash rolling forward. It is also spiky or streaky in places. It does not read as a soft low disc spreading about 1.4 u, and it thins away quickly (hit t=1.05 onward). miss t=1.3-1.8 is the worst: a vertical white slab and a horizontal slab at right angles, with small stray chunks. It reads as glitchy cards, not a low sinking haze. It also lacks the concept's soft, sinking, blue-grey haze.
> 5. Rune upgrade: PARTIAL. The 5-rune ball in five and five26 is clearly larger, and the 5-rune puff in fivetap t=0.9 is wider. It does not give awe. The ball is not much more spectacular, the trail is not dramatically bigger, and the aftermath is the same small white patch. one26 versus five26 is barely different at the game camera.
> 6. Material, not objects: PARTIAL. The ball has blue-grey shading and reads on the warm floor. The puff is flat, opaque white with hard edges, like the accepted references' "a little flat and white" complaint. The miss slabs read as flat planes. The blast wave and soft volume of the cold-cold-cold-area reference are missing.
>
> Matches what the user described? Partly. The flight and ball match panel 1. The hit and wash do not match the concept's bursting chunks with a soft puff rolling on past the target.
>
> Biggest problem: the puff is opaque, flat, plane-like white (hard-edged cards in miss, a clump on the goblins in hit) instead of a soft, low, sinking, translucent blue-grey haze that rolls on along the flight line.
>
> Changes that would most raise the grade
> 1. Rebuild the puff as many soft, low, additive-and-alpha particles (like the Frost spray reference). Give them varied sizes and blue-grey to white shading, and have them roll forward half a radius from the impact while sinking and spreading over about 1 s. Use no vertical card planes; keep everything flat or volumetric on the floor.
> 2. Make the hit burst read: add more visible packed-snow chunks (blue-grey, tumbling, with gravity) and a quick bright flash of powder at t=0 to 0.15. The chunks currently barely show, and the miss shows a few tiny stray bits.
> 3. Scale the upgrade: at 5 runes use a larger, denser powder trail that starts at ball width and sheds more, plus a larger puff with a visible leading edge. Also lengthen the trail at the game camera (one26 and five26 are faint), and fill the brown gap near the staff by starting the trail at the ball position from frame one.

The same grade, but the biggest problem moved: from where the puff is (a stamp) to what it is made of (opaque, flat, hard-edged). Not the same problem twice, so the structure stays and round 5 works on the material.

### Round 5 (mode 3, the last critic round)

Changed (round 4's asks 1 and 2, kept in the volume rather than rebuilt as particles: the painted puffs were mode 2's, the structure that stalled): the hit's haze thinner and softer: lower extinction (3.6 against the trail's 5.5), a wider soft edge (density 0 to 0.5 fades in, not 0 to 0.25), shaded a step bluer in its body; the front lower (its wall 0.6 + 0.08 Rp tall at the break, 0.28 settled, settling by 0.7 s), so it no longer stands as a slab seen from the side at view 16; more and bigger chunks (`10 + 3n`, R × 0.18–0.42). A first try at extinction 2.3 and a 0.75 edge made the 5-rune wash too faint to read, so it was set halfway back.

The final check judged round 5 (Codex, below), so there was no separate fifth Claude verdict.

### Final check (Codex gpt-6.2-astra on round 5, frames attached)

> **Grade — ok.** The throw sells speed and weight. The snow is most convincing in silhouette and least convincing when the ball breaks apart.
>
> 1. **Cold first — Pass.** At view 14 the white ball, blue-grey underside and powder wake read as a snowball. At view 26 the wake carries much of that read, especially on the small throw (five, 0.1 s, five26, 0.1 s, one26, 0.2 s).
> 2. **Tapering, sinking trail — Fail.** The wake starts about as wide as the ball and frays to a narrow tail, but its dense middle stays at flight height. The oldest powder fades with little visible settling (close, 0.217–0.25 s, strip, 0.233–0.333 s).
> 3. **Straight, fast flight — Pass.** The head advances nearly equal distances at the same height every 1/30 s. The wake marks the ground it has already crossed (strip, 0.1–0.333 s).
> 4. **Forward frost wash — Fail.** The empty-scene miss shows some forward travel. By 1.8 s the leading crescent has separated from the oval beneath the breakup, and at 2.2 s that oval is the clearest shape left. The disc never reads as one low, spreading wash (miss, 1.3–2.2 s).
> 5. **Rune upgrade and awe — Fail.** The larger ball is obvious at game scale (one26 and five26, 0.2 s). The five-rune tap still breaks into a small handful of chunks, and its wash gains too little visible breadth or weight to sell the upgrade (hit and fivetap, 0.6–0.9 s).
> 6. **Material and contrast — Fail.** The blue-grey shading holds the head against sandstone, but the hard-edged patches look like plates. At breakup the pieces resemble miniature copies of the ball (close, 0.183 and 0.55 s).
>
> **Does it match? Partly.** The packed-ball silhouette and flight are there. The powder loses the ball’s momentum at impact.
>
> **Biggest problem —** The terminal puff splits into two white marks just when the player should see where the chill travels.
>
> **Highest-impact changes**
>
> - Carry one ground-hugging powder front forward from contact. Let it widen into the disc centred half a radius ahead, then settle and thin across that footprint. Scale its breadth with Cold count.
> - Give the ball a continuous blue-grey underside, an uneven packed-snow rim and a few irregular, crumbling clods on breakup.
> - Keep the full-width wake at the head. Make older powder finer, narrower and visibly lower.

## Final state

**Mode 3, ok** (the critics' grades: phase-1 winner mode 2 ok → round 1 weak → round 2 weak, stalled → round 3, mode 3, ok → round 4 ok → final check ok). Knobs: `3d.missile.frost.mode` 3 (0..3, every candidate still reachable), `size` 1, `trail` 1, `wash` 1, `light` 1.

- The ball: a toon packed snowball (lumpy icosphere, three bands with blue-grey shade and a steel rim), tumbling, dead straight, shedding painted cold-mist puffs off its surface into a tapering trail that drifts out and sinks (rate `60 + 12n`, life `0.24 + 0.05n` s).
- The charge: the ball packing at the staff inside a thin broken spiral of powder.
- The hit: a ray-marched front of powder: a crescent wall across the line that rushes on from the break to past the disc's far edge (`1.8 Rp (1 - e^(-i/0.22)) + 0.3 i`), billowing, leaning forward and sinking as it slows (gone by 1.2 s), a long low haze behind it over the disc (long along the line, narrower across, its noise streaked along the line, thinning over 0.7–2.3 s), a quarter-second burst at the break, `10 + 3n` packed-snow chunks thrown on the way it flew, crumbling, and a cold light. Charged throws: the volume's burst at each pierced body, carried on.

Open (the final check's three, all agreed by earlier judges): the trail's dense middle stays at flight height (more sinking, older powder finer); the hit's front and haze separate into two marks by 1.8 s on a miss, where one spreading wash was wanted; the 5-rune hit gains too little breadth and weight for awe, and the chunks read as small copies of the ball (faceted, not crumbling clods).

## Take 2 (the user's notes, 2026-12-03)

The user, on the draft (verbatim, on both missiles): "I didn't review everything yet. It looks like a good start. I think likely the ball should be faster and the tail should get longer. Maybe the shape of the ball squishes a bit too to convey motion. I think there should be some AOE at the end, probably scaled by the elements added".

Done in the sim first ([decision](../../decisions/design/2026-12-03-missile-speed-and-splash.md)): every Earth missile flies at 25 u/s whatever the charge, and a carried rock splashes what it carries where it ends (Cold's frost puff is now this splash): a disc of radius `rec.splash` (1.4 u + 0.3 u per carried rune past the first) centred half its radius on along the flight. The look changed only in `missile-frost.ts` (mode 3, the default; modes 0 to 2 still on the knob).

Evidence (`game/shots/fx/`): `fz2base-*` (the draft at the new speed, before any change; its `miss` sheets were timed for the old speed and show only the late aftermath), then `fz2r1-*`, `fz2r3-*`, `fz2r4-*`, `fz2r5-*`: `strip2`/`strip5` (view 14, 1/30 s), `hit2`/`hit5`, `miss2`/`miss5` (view 16, the end of the range), `fly2`/`fly5` (view 18, the whole flight; from r2), `g26-2`/`g26-5`, `crowd5`, `close` (view 7). Each judge was a fresh Claude subagent given the frames, the sim's numbers, the user's words, the judges' open items, the concept (`missile-frost-1.jpg`, panel 1 and the bottom row) and the draft's frames for "nothing got worse".

### Rounds 1 and 2 (not judged) and round 3

Changed:
- **The wash is the sim's disc** (from `rec.splash`, every carried rune; the Cold-only rule is the fallback), rebuilt as ONE low wash: the disc laid down behind a front that runs from half a radius behind the break to the far edge (`Rp (-0.5 + 2.1 (1 - e^(-i/0.15))) + 0.12 i`), the front an arc with its middle leading, billowing taller while it runs and settling into the wash (so it can't part from the haze: the "two marks"), thinning over 0.7 to 2.3 s; a steep edge on the disc's radius so the noise's tearing doesn't spread it past the disc. Flakes settle over the disc.
- **The trail tapers and sinks:** the shed mist puffs live longer (`0.34 + 0.08n` s, a longer trail), shrink as `(1 - q)^1.6` and settle toward the floor (to about 0.15 u, time constant `0.1 + 0.03n` s).
- **The ball:** stretched along its flight in the world (not with the tumble), 1.22 along and 0.92 across, eased in from a squash out of the charge (0.85 along, 1.1 across) over 0.07 s; flattened against what it hits for the frame it breaks; shaded with the sphere's own normal and only a third of the lumps' facets, soft tone bands and a fine packed grain (packed snow, not cut ice).
- The volume's box made long enough for the front (a straight edge in round 1 was the box cutting it).

Judge, verbatim:

> **Grade: ok**
>
> 1. **Trail: FAIL.** The trail is long and grows with runes (fly2 vs fly5 at t=0.5, strip5 t=0.167). But for most of its length it is an even band at flight height (fly5 t=0.2–0.3, strip5 t=0.167–0.2). It only thins at the far tail. At 2 runes it starts about half the ball's width (fly2, close t=0.117), so it never begins as wide as the ball. It never rises, but it hardly sinks either.
> 2. **Ball: PASS (weak).** It now reads as a lumpy packed snowball with blue-grey shading, not faceted ice (close t=0.083–0.15). The stretch is barely there. It is slightly oval at most, so it doesn't read as motion. At impact it squashes into a hard, edge-on white disc or plate (close t=0.183–0.25, miss2/miss5 t=0.6), which reads as a coin, not a snow squash.
> 3. **Splash: FAIL.** It is one mark now and washes forward on a miss (miss5 t=0.8–1.5), so the split is fixed. But the wash opens as a hard-edged, opaque white crescent wall (miss5 t=0.73–0.8, strip5 t=0.233). It ends up a stretched oval about 5.7 u long but only about 3 u across at 5 runes (miss5 t=1.1), so it is too narrow for the 4.6 u disc. A warm glow patch also appears ahead of the ball before it lands (miss2/miss5 t=0.6–0.67).
> 4. **Scaling: PASS.** The 5-rune trail and splash are clearly bigger (hit5 t=0.45, g26-5 t=0.45). In crowd5 the goblins stay readable at t=0.267–0.8. It is solid but not awe: the burst is a white smear, not a blast wave.
> 5. **Cold material: FAIL (borderline).** The ball and trail have some blue-grey. The wash and impact are flat opaque white with no shading or powder grain (hit5 t=0.45–0.9, miss5 t=1.1). That is exactly the "flat and white" read the user flagged.
> 6. **Nothing worse: FAIL.** The impact got worse. PREV burst into puffy powder (PREV-close t=0.183). BUILD shows a hard, flat white sheet (close t=0.25, strip2 t=0.233). The 5-rune aftermath is also a denser, more opaque white blob than PREV's lighter haze (hit5 t=0.6 vs PREV-hit5 t=0.6).
>
> **Does it match what the user described?** Partly. It is faster, has a longer tail and has an area splash that scales with runes. But the squash reads as a flat plate, the trail is a band rather than the classic tail, and the splash is a flat white stamp rather than a snowy blast wave.
>
> **Single biggest problem:** The impact and splash are flat, opaque, hard-edged white geometry (the crescent wall and the plate). They are not soft snow powder bursting and rolling outward.
>
> **Three changes:** 1. Replace the crescent and plate impact with a burst of packed-snow chunks plus soft powder puffs. Make the wash a translucent, blue-grey-shaded haze with a soft, noisy edge that rolls out across the full disc: 4.6 u across at 5 runes and centred ahead. Drop the pre-impact glow patch. 2. Shape the trail: start it at the full ball width, then taper it to nothing and sink it toward the floor over its length. 3. Make the flight stretch visible: about 1.3 to 1.5 times longer along the flight, rounder at the front. Keep the squash brief and three-dimensional (a flattened snowball), not an edge-on disc.

(The "3 u across" is the camera's foreshortening of the disc across the line as much as the wash; the warm glow ahead of the ball is not this look's: it has no light in flight, and the Fireball's judges saw it too, so it is the lab's.)

### Round 4

Changed: the front's crest lower (`0.18 + 0.05 Rp` over the wash, from `0.4 + 0.1 Rp`), the wash thinner (extinction 2.4 against 3.6), a wider soft edge and a step bluer; the hit squash milder (0.84 along, 1.1 across); the flight stretch stronger (1.4 along, 0.88 across); the trail puffs as wide as the ball at birth, tapering `(1 - q)^2`, sinking faster (`0.07 + 0.02n` s); the trail's life `0.45 + 0.1n` s.

Judge, verbatim:

> Grade: weak
>
> 1. **Trail: FAIL.** It is long and grows with runes, but it is an even band all the way back to the staff. It doesn't taper to nothing, and at the 1.4-u flight height you can't see it sink (strip5 t=0.133–0.2, close t=0.117–0.15). At 5 runes it reads as a thick white slab, not "the classic tail". Only fly5 t=0.5 thins at the old end.
> 2. **Ball: FAIL.** It is stretched into an oval, which is good, and there is a slight squash at the end (miss2 t=0.6). But the hard dark-blue outline and smooth or angular faces make it read as a porcelain egg or faceted rock. At hit5 t=0.2 and g26-5 t=0.167 it is a see-through glassy shell, close to Ice. The packed-snow lumpiness of the PREV ball (PREV-close t=0.083) is gone.
> 3. **Splash: FAIL.** The miss now gives one wash pushed ahead of the end point, so the two-mark problem is fixed (miss5 t=0.73–0.9). But it is far too small. At 5 runes it is about 1.5–2 u across against the 4.6 u disc, roughly 3 ball-widths where it should be about 7; miss2 is also about half size. It looks like a flat opaque blob stamped at the impact, not a low spreading wash. On hits it is barely visible under the goblins (hit2 t=0.3–0.6, g26-2 t=0.45), so a player can't see what got caught. A stray warm glow sits ahead of the ball at miss t=0.6–0.67.
> 4. **Rune scaling: FAIL.** The 5-rune trail and ball are bigger, but the splash isn't much bigger and gives no sense of awe. In crowd5 the splash can't be told apart from the Chilled frost. The goblins stay readable.
> 5. **Reads as cold: FAIL, barely.** The trail powder reads as snow. The wash is flat pure white with no blue-grey shading, and the burst chunks are small blue bead clusters (miss t=0.73–0.9), close to the "opaque sprite cluster" the user rejected.
> 6. **Nothing worse than PREV: FAIL.** The ball material got worse (glassy or outlined instead of lumpy snow), and the trail lost the wispy tapered tail PREV had (PREV-close t=0.15–0.183). The hit burst onto the goblins is weaker at 2 runes (PREV-hit2 t=0.2 against BUILD-hit2 t=0.2).
>
> Does it match what the user described? **Partly.** It is faster, the tail is longer and the ball stretches, as asked. But the area effect at the end is too small to read as scaled by the runes, and the ball has drifted from "the snowball is good".
>
> Biggest problem: the splash is a small white blob, about half the sim's disc or less, and invisible on hits. The area of effect the user asked for doesn't read.
>
> Changes that would raise the grade most: 1. Build the splash to the sim's disc: 2.8 u / 4.6 u across, centred half a radius ahead of the end point. Make it a low, uneven powder sheet with blue-grey shading that rolls outward in the flight direction over about 0.3 s, then thins. Keep it visible on the floor around and past the goblins. 2. Taper the trail: as wide as the ball at the ball, shrinking to nothing within its length, sinking toward the floor and breaking into wisps at the old end. No continuous band back to the staff. 3. Restore the packed-snow ball: lumpy silhouette, soft blue-grey shading, no dark outline and no see-through shell. Keep the stretch, rounder at the front.

(Round 4's thinner wash lost its thin parts entirely, so it shrank to half the disc: a step back.)

### Round 5 (the last)

Changed: the wash's edge back out to the disc's radius (`(1.08 - max(rr, yF/H)) 2.2`), extinction 3.4, a step bluer again; the ball lumpier (half the lumps' facets) with a lighter steel rim (0.5 against 0.85); the trail's puffs `1.25 (1 - q)^3` of R wide, its life `0.38 + 0.09n` s, so it narrows within a short throw too.

Judge, verbatim:

> **Grade: ok**
>
> 1. **Trail: PASS (just).** In fly2 and fly5 (t=0.3 to 0.5) the trail is long, longer at 5 runes, starts about as wide as the ball, then thins, sinks a little and fades out. It never rises. Up close at 5 runes it reads as a tube, not a taper: strip5 t=0.1 to 0.133 shows an even, wide white band running all the way from the staff to the ball.
> 2. **Ball: PASS.** close t=0.083 to 0.15 and fly2: a lumpy ball, slightly egg-shaped and rounder at the front, white with blue-grey shading. It reads as packed snow, not ice. The stretch is very slight, and the impact shows no squash. At strip5/hit5 t=0.167 to 0.2 the ball shows as a see-through shell with a seam, more like a bubble than snow.
> 3. **Splash: FAIL.** It is now one mark, roughly the size of the sim's disc, and it covers both goblins (hit5 t=0.45 to 0.9). The two-mark problem is fixed. But it doesn't arrive as a low wash. In miss2 and miss5 at t=0.67 to 0.8 it shows up as an upright white crescent wall with a hard curved front edge. By t=1.1 to 1.5 it has become a solid round white blob, which is exactly the round stamp to avoid. There is also a warm yellow glow on the floor ahead of the end point (miss2/miss5 t=0.6 to 0.67).
> 4. **More runes: PASS.** hit5 and g26-5 give a clearly bigger trail and a big disc. In crowd5 (t=0.367 to 0.8) every goblin stays readable inside it.
> 5. **Reads as cold: FAIL.** The ball and trail pass. The splash, the largest and longest-lasting part, is flat, opaque, solid white with almost no blue-grey and no change in thickness (hit5 t=0.6, miss5 t=1.1). That is exactly the user's "flat and white" complaint, and it reads as a cut-out shape, not as frost.
> 6. **Nothing worse than PREV: FAIL.** One regression: at impact, PREV showed packed-snow chunks bursting off the first goblin (PREV-close t=0.25, PREV-hit5 t=0.233 to 0.3). In BUILD, a see-through sphere and a white blade-shaped sheet mostly replace them (BUILD-close t=0.183 to 0.25, strip5 t=0.167 to 0.2). The settled splash is also much more opaque than PREV's haze.
>
> **Does it match what the user described?** Partly. It is faster, has a long tail and now has an area splash that scales with runes. But the splash is a white stamp rather than a frost haze washing on, and the burst into snow chunks is weaker than before.
>
> **Biggest problem:** the splash is a flat, opaque white cut-out. It arrives as an upright crescent wall and settles into a uniform round disc, with no blue-grey shading, no thin areas and no low rolling haze.
>
> **Changes that would most raise the grade:** 1. Rebuild the splash as a low, see-through haze: peak opacity around 0.5 to 0.6, blue-grey shading with denser and thinner patches, and a soft broken edge that drifts on in the flight direction. Replace the upright crescent with a rolling bank no higher than a goblin's knees. 2. Bring back the burst of packed-snow chunks at impact, add a short squash of the ball as it hits, and remove the see-through shell or bubble look at t=0.167 to 0.2. 3. Taper the 5-rune trail from the ball outward (strip5 t=0.1 to 0.133), with powder breaking up near the staff, and remove the warm glow ahead of the end point on a miss.

### Where take 2 ends

- **Fixed:** the miss's two marks (one wash now, every judge from round 3 on); the ball reads as packed snow, not ice (round 3 and 5); the splash is the sim's disc and scales with runes (round 5; round 4's was too thin to show its size); the trail is long and grows with runes.
- **Open:**
  1. **The wash is flat opaque white and settles into a round disc** (rounds 3 and 5's biggest problem, the same as the draft's "a little flat and white"). The thickness that makes it show its true size is what makes it a flat white cut-out; a thinner haze (round 4) lost its size. The next try is the material, not the shape: a see-through haze with blue-grey patches and real thin areas (a density from the noise, not a slab with a noisy edge), its crest a low rolling bank.
  2. **The burst:** the chunks of packed snow at impact read weaker than the draft's (round 5), and the flattened ball for the frame it breaks reads as a plate or a see-through shell; to look at in the clips, perhaps drop the hit squash.
  3. **The trail at 5 runes on a short throw** is still a wide band from staff to ball (strip5); it tapers only over a long flight (fly5). A tail that tapers within the distance flown would be shorter on long throws: the user's "longer" and "the classic tail" pull against each other at 25 u/s.
  4. The warm glow on the floor ahead of the ball before it lands is not this look's (it has no light in flight); likely the lab's.
- **Clips** (view 14, 3 s): `game/shots/fx/fz2-2-hit.mp4`, `fz2-5-hit.mp4` (on the goblins), `fz2-2-miss.mp4`, `fz2-5-miss.mp4` (empty floor, to the end of the range).

## Take 3 (three rings, 2026-12-03)

The user's words, the sim's rings, the correction to one blast with a truthful outer border, the checklist and the evidence's names are as in the [Fireball's take 3](2026-12-02-fireball.md#take-3-three-rings-2026-12-03) (here `fzJ<round>-*`, the knob `3d.missile.frost.rings`). Item 8 here: Cold as material (packed snow and powder with blue-grey shading; the standing complaints: the wash "a little flat and white", a flat opaque disc, and a burst of chunks weaker than the draft's). The take-2 open items stood: the wash a flat opaque white disc, the chunk burst weak.

### Round 1
Changed: mode 3's hit volume holds the three zones blended into one: a dense burst of powder over r1 on the end, gone in a quarter second; the wash over r2 (centred 0.3 on) with a modest body, so the noise tears real thin parts in it, thinning smoothly outward (no edge of its own), its crest a low bank, no more than about 0.6 opaque; a thinner, lower haze over r3 racing out faster all round, its edge steep on r3, no more than about 0.35 opaque, the two met with a smooth max; rime on the floor over r3 behind the outer front (faint, patchy, crystalline lines, densest in a band at the edge, fading over two seconds); flakes over the whole of r3; more and bigger chunks; a white flash on r1 then a cold light over r3; the shake scaled by r3.

Judge, verbatim:

> Grade: ok. The sizes are right and the outer border is in the right place, but the splash reads as a flat, even ground disc stamped on the floor, not one blast that is dense at the centre and thins outward.
>
> 1. One continuous blast: **fail.** There are no ring steps between zones, which is good. But from t = 0.7 on (tap5, force5, force5-26) the frost disc is about equally bright everywhere, and its edge is slightly brighter than its middle. The dense centre lasts only about t = 0.3–0.4 (the chunk pile and white cone). After that nothing thins outward.
> 2. Outer border at r3: **pass.** In tap5-rings at t = 0.7–1.2 and force5-26-rings at t = 0.9–1.4, the edge of the frost sits on the largest circle, just inside or right at it. It is readable as a pale, crackled edge. It is a fairly crisp line rather than a soft fade, though.
> 3. Truth on bodies: **pass (mostly).** In tap5 all four goblins stand inside the frost by t = 0.7, which is correct. In tap2 the small disc covers G1 and fades near G2 and G3; I can't tell which side of the line G3 falls at this scale. In the force throws the goblins are untouched and the splash is far past them, which is correct.
> 4. Washes forward: **partly.** The disc is shifted forward of the end point, and force5 at t = 1.4 has streaks along the flight line. Still, the shape is a symmetric ellipse that reads as a round stamp, not a wash with a leading edge.
> 5. Huge on a 5-rune full charge: **partly.** In force5 view 14 at t = 0.9 the disc fills about half the frame, so the size is there. But it is a faint ground decal with a small handful of snow chunks and almost no airborne powder or height. At view 26 (t = 0.9–1.4) it reads as a large pale puddle, not awe.
> 6. Quick 2-rune throw stays modest: **pass.** In tap2 at t = 0.7–1.2 the disc is small and goes away quietly.
> 7. Nothing got worse than PREV: **pass, with one doubt.** The flight and tail match PREV or are better, and the opaque white blob is gone. The impact burst is about as weak as before: a few snowballs at force t = 0.75–0.9, and a small pile at tap5 t = 0.3–0.4.
> 8. Cold as material: **partly.** It is no longer an opaque white disc, and the crackle reads as rime. But it is almost pure white with no blue-grey shading. There is no powder or haze drifting thin at the edge, and the impact chunks still don't read as a strong burst of packed snow.
>
> **Does it match what the user described? Partly.** The outer border is there and truthful, and nobody is wrongly caught. But it is not "much larger blast ... full impact, reduced, just element": there is no visible falloff from a heavy centre to a light element-only fringe, and the edge is the brightest part.
>
> **Biggest problem:** the splash is an even, flat ground stamp. The centre is no denser than the reach, so the player can't feel full impact versus element-only, and the full charge has no volume.
>
> **Changes that would most raise the grade:**
> 1. Make density follow the zones: heavy packed snow and a bright opaque core within r1/r2, fading through powder to thin rime and haze near r3. Drop the bright rim line, or make it a soft, broken front of drifting powder.
> 2. Add airborne volume on big splashes: a billowing powder cloud thrown forward along the flight, plus more and larger packed-snow chunks on force5, so it has height and awe at view 26.
> 3. Give the snow blue-grey shading in the folds and on the rime cracks, and stretch the disc forward into a teardrop or fan with a leading edge, so it reads as a wash rather than a circle.


### Round 2
Changed (round 1's asks): the rime heavier toward the middle and thinning outward, its edge broken by the patches about r3 (no bright band); bluer rime; the wash taller toward the end and on a big splash (a billow with height, lowering outward), up to about 0.78 opaque in the middle; the burst out to r1 or 0.3 r2; the haze shaded a step bluer; more chunks on a big splash.

Judge, verbatim:

> Grade: ok
>
> 1. One continuous blast: pass. force5-26 at t=0.9 and 1.4 shows dense powder at the impact thinning to a light rime haze, with no ring steps. tap5 at t=0.4 and 0.7 also shows one sheet. The faint denser streak in the middle at force5 t=1.4 reads as the core, not as a step.
> 2. Outer border readable and truthful: pass. force5-26-rings at t=0.9 and 1.4: the haze edge sits right on the largest circle on all sides (frame x about 805 to 985), with a soft rime edge. tap5-rings at t=0.4 and 0.7: the frost disc fills the outer circle and stops at it. At t=0.68 to 0.75 it is still growing and well short of the circle, which is fine as a growth phase.
> 3. Truth on bodies: partly pass. In tap5 all four goblins stand in the rime (t=0.4 to 1.2), which is correct. In tap2 G4 is clearly untouched and G1 and G2 are frosted. G3 (the lower goblin) has white powder around its feet at t=0.4 to 0.7, but it should be just outside the reach. That is borderline and probably acceptable, since the edge is soft. In the force throws nothing frosts the goblins, which is correct.
> 4. Washes forward: pass. In force5 at t=0.75 and 0.9 the haze reaches well past the end point and the chunks fly forward. In tap5 the disc sits ahead of the impact.
> 5. A 5-rune full charge feels huge: partly. At view 14 (t=0.9) it fills half the frame and reads as big. At view 26 it is a pale oval, about a goblin group's width across. It is large but flat: no height, no billowing powder cloud, and the chunk burst is a small cluster.
> 6. A quick 2-rune throw stays modest: pass. tap2 is a small puff at the goblins' feet, and force2 is a small oval.
> 7. Nothing got worse than PREV: pass, with a caveat. The flight and tail are as good or better. The opaque white disc PREV left behind (5-miss t=0.9 to 1.5) is gone, replaced by translucent rime. The caveat: at force5 t=0.645 to 0.75 the impact shows a curved white curtain with a hard straight bottom edge, which looks like a flat card.
> 8. Cold as material: partly. The outer rime crackle and thin haze are good (force5 t=1.4 to 2.3). The core and chunks are still near-pure white with almost no blue-grey shading. The chunks look like a clump of popcorn floating above and to the right of the impact (force5 t=0.75 to 0.9) rather than packed snow bursting outward and landing.
>
> Does it match what the user described? Partly. It is one blast with a soft, honest outer border that washes forward and scales with runes, which is what the user asked for. But the "a little flat and white" complaint and the weak chunk burst are only half fixed.
>
> Single biggest problem: the impact moment. A flat white curtain card plus a small, floating, unshaded clump of chunks gives the fully charged 5-rune blast no punch or volume.
>
> Changes that would most raise the grade:
> 1. Replace the curtain card with a radial burst of packed-snow chunks. Give them blue-grey shaded undersides, throw them outward and forward along the floor, and have them bounce and settle, so the chunks don't hang in mid-air.
> 2. Add a short-lived, low billowing powder cloud with real height over the inner zone, shaded blue-grey on its lower side, so the view-26 force5 reads as a big event rather than a decal.
> 3. Tint the wash's core toward cool grey-blue, with white only on the highlights, and pull the G3 side of tap2's soft edge slightly inward so a goblin outside the reach stays clean.


### Round 3
Changed (round 2's asks): the front's crest (the upright white "curtain card") nearly gone; the impact a billow of powder that drops to sit on the floor, swells, rolls on a little and rises as it thins over 0.8 s, bigger with the splash; the chunks thrown out low and hard round the front half, landing and skidding; the haze and burst a step bluer; the rime's edge pulled a little in (its fade from 0.91 to 1.02 of r3).

Judge, verbatim:

> Grade: ok (close to good; the shape and reach are right, the material is still the weak part)
>
> 1. One continuous blast: PASS. force5 at t=0.9 (view 14 and 26) has a bright core that thins into crackled rime with no ring steps. tap5 at t=0.4 to 0.7 is one soft field. The chunk cluster sits forward of the core rather than on it, which works.
> 2. Outer border readable and truthful: PASS. On force5-26-rings at t=0.9 the drawn rime edge ends on the largest circle on both sides, perhaps a hair inside it. By t=1.4 the faint crackle fills right out to it. On tap5-rings at t=0.4 the haze edge lies on r3 on the left and right. The border is soft (a thin crackle and haze edge), but you can read it.
> 3. Truth on bodies: PASS, mostly. In tap5 all four goblins sit in the frost, which matches all four being caught. In tap2 G4 (far right) stays clean, and the frost hugs G1 and G2. The goblin on the r3 edge gets only a few wisps, so "just outside" versus "just inside" can't be told apart. That is acceptable at that margin. On the force throws the goblins are untouched.
> 4. Washes forward: PASS. force5 at t=0.68 already spreads well ahead of the ball, and the field at t=0.9 lies mostly past the end point. tap5's field leans toward +x past G4.
> 5. Five-rune full charge feels huge: PARTIAL. At view 14 (t=0.9) it fills a quarter of the frame and has real weight. At view 26 it is a pale oval about two goblin-group widths across. It is big, but it is not awe. There is no height, no burst moment and no plume above the ground.
> 6. Quick two-rune throw stays modest: PASS. At tap2 t=0.4 to 0.7 it is a small puff and some wisps around the bodies.
> 7. Nothing worse than PREV: PASS. Flight and tail are the same or better: force5 at t=0.6 has a long, soft powder tail. The impact chunks are clearer than PREV, where the miss read as an opaque white blob. The flat opaque disc from PREV (fz2-5-miss, t=1.1 to 1.5) is gone.
> 8. Cold as material: FAIL. Everything is still near-pure white. I see almost no blue-grey shading on the snow chunks, the core smear or the haze, and the core at force5 t=0.9 and t=1.4 is still a flat white wash lying on the floor. The rime crackle helps, but it is white too and reads as faint scratch lines. Powder drifting thin in the air is barely there. The impact chunk burst is better than PREV but still small next to a full-charge blast.
>
> Does it match what the user described? Partly. It has the shape the user described: one blast, dense to thin, a soft but honest outer edge, carried forward, and big for 5 runes with little for 2. It does not yet have the look: it stays a white, flat, ground-level wash rather than packed snow with powder and blue-grey frost, and at the game's own camera (view 26) the full charge is not huge.
>
> Single biggest problem: the material is flat and white. There is no blue-grey shading or volume, so the user's standing complaint ("a little flat and white") still applies.
>
> Changes that would most raise the grade:
> 1. Shade everything cold. Give the chunks and powder blue-grey undersides and shadowed sides. Tint the outer rime and haze pale blue so the edge reads as frost and not as a white smear.
> 2. Give the impact height. Add a rising and settling powder plume and a larger, longer-lived burst of packed chunks that scales with runes, so the 5-rune force reads at view 26.
> 3. Make the rime denser and brighter near the r3 edge (frost feathers, a glint), and make the core a packed-snow mound with relief rather than a flat bright decal.


### Where take 3 ends
- **Kept** (round 3, ok, close to good): one blast, dense to thin, no ring steps; the outer border truthful on r3 (the rime and haze end on the outer circle), soft but readable; the bodies honest; it washes forward; big at five runes, small at two; nothing worse than take 2 (the flat opaque disc is gone).
- **Open:**
  1. **Still white:** the snow, the core and the rime read near-pure white, with too little blue-grey (every round). The volume's tones are shared with the flight's powder, which judges liked; a colder palette for the hit only is the next step.
  2. **Awe at view 26:** a full charge is a big pale oval with too little height; the billow helps at view 14 but not at the game camera.
  3. **The chunks:** better than take 2, but white and read as "popcorn" in a clump; they need shading and a wider, landing scatter.
  4. The rime's crackle can read as scratch lines; a judge asked for frost feathers and a glint at the edge.
- **Clips** (`game/shots/fx/`, 3 s from -0.1 s, 30 fps; recipes in the report): `fz3-2-tap.mp4`, `fz3-5-tap.mp4`, `fz3-2-force.mp4`, `fz3-5-force.mp4` (view 14, into the goblins), `fz3-5-force-miss.mp4` (view 26, empty floor, to the end of the range).
