# The Steam boulder, phase 1 (2026-12-03)

Recipes `earth,fire,water/force` (3 runes), `earth,fire,water,water/force` (4) and `earth,fire,fire,water,water/force` (5); the `/tap` quick throws too. There is no 2-rune Steam boulder: Steam needs both Fire and Water. Earth's missile carrying Fire and Water: the sim marks it `PF.scald`, and `rockKey` gives it the look key `STEAM`. Under rule set C the carried element sets the look and the carrier gives the shape: a hot ball of scalding steam, not a rock that steams ([second element dominates](../../decisions/design/2026-12-01-second-element-dominates.md)). File `game/packages/client/src/view3d/fx/missile-steam.ts` (class `SteamBoulder`, registered with `EarthFx.carry(STEAM, …)` in `view3d/spells3d.ts`; the hook is `fx/missile-look.ts`). The structure knob is `3d.missile.steam.mode` (0, 1, 2). Built the way [the Fireball](2026-12-02-fireball.md) and [the Frost boulder](2026-12-03-frost-boulder.md) were, on the sim as it now is: every Earth missile at 25 u/s, a carried rock splashing in three rings where it ends ([decision](../../decisions/design/2026-12-03-missile-speed-and-splash.md)). The splash carries the scald (`effects.ts` `splash`: the full hit on the impact ring, Fire and Water's hit at `splashPower` over the reduced ring, the statuses alone over the outer ring); unlike the Steam spray's cast it leaves no steam cloud zone.

The loop is [the judged loop](../../vfx-workflow.md#5-iterating-without-the-user-the-judged-loop): a fresh Claude subagent (Sonnet) for each judge, Codex (`gpt-6.2-astra`, text only, the frames attached) for the final check.

## The concept and the motion line

The pick (Claude's, pending the user's look): [`missile-steam-1.jpg`](../spell-concepts/missiles/missile-steam-1.jpg), panel 1 (a glowing peach-white ball of steam with a steam trail) with panel 2's droplets (small droplets flung off the ball). The bottom row: charge (a hot glowing ball at the staff), hit (the steam bursting over the goblin and hiding it, droplets flying), aftermath (steam lingering and rising, the goblin half hidden).

The user's note on the concept, verbatim: "The motion should be very fast so there isn't really time for the steam to rise".

Motion line (Claude's): a hot, white-cored ball of steam flying dead straight and fast, its steam torn straight back into a long tapering tail that hangs where it passed and never climbs (the flight is too fast for that), boiling droplets flung off it and falling; on the hit the ball's steam is thrown ON along the flight as a scalding jet that runs out over the splash, its running head a rolling billow, droplets thrown on in low arcs; only then does it billow up, rise and thin, leaving the stone damp.

## The user's words

- On missiles (verbatim, every boulder): "I think likely the ball should be faster and the tail should get longer. Maybe the shape of the ball squishes a bit too to convey motion. I think there should be some AOE at the end, probably scaled by the elements added"; "tail should be an emergent property of the movement rather than baked in"; "with real movement speed, the tail has to be significantly longer to give the right impact"; "Agree we need to make sure there is enough awe at 5 runes. I recommend an explosion at the landing."
- The Fireball, kept: "Good tail, I really like the directionality of the explosion." The Frost boulder (combo-17): the burst "looks pretty good, but I'd expect it to obscure the goblins more, looks like it's drawn under them."
- The rings: "not necessarily a sharp border. But obviously enemies shouldn't be affected if it clearly doesn't look like they should be".
- Clips: "It's hard to tell since all these clips are at a very short travel distance". General: "what works in motion is very different than what works in a still image"; not "a very obvious cluster of opaque sprites".
- Today, on the Arcane burst: "Arcane explosion should look less like gas" (Steam is a gas, but must still read as a violent blast).
- Steam (repo search: [spell-look.md ## Steam](../../systems/spell-look.md#steam), the [Steam beam record](2026-12-01-codex-beam-steam-2.md), the [3D thread](../../threads/spell-effects-3d.md)): the Scalding spray and its mix "Build from it", "these all look pretty reasonable"; Steam's ring, burst, cloud, Scald and bodies all "keep"; the Steam beam: "it should be a pretty concentrated jet of steam"; "it looks too slow, a cloud drifting insted of a scalding spray"; "Steam looks kinda cool, but not like a beam, it's moving 10x too slow." The card: warm white lit, cool grey in its rolls, a peach heat only where it's born, never blue; buoyant (rises); a few scalding droplets; residue damp darkened stone drying from its edge.

## The spec

- **Job:** a heavy scalding projectile you can dodge: who threw it, where it's going, and how far the scald reaches where it lands.
- **Silhouette:** a hot white-cored ball of steam with a long straight tail as wide as the ball where it leaves it, tapering to nothing; on the hit, a jet of steam thrown on along the flight.
- **Leading element:** Earth's missile gives the shape (a straight, fast, heavy ball the size of the sim's rock at 25 u/s); Steam gives all of the material. No stone.
- **Movement:** fast and straight; stretched along the flight, squashed out of the charge and flat against what it hits. The tail is steam left where the ball passed (its noise fixed in the world), streaming straight back, widening a little where it is oldest, never rising. On the hit the steam keeps the ball's momentum: a jet runs on to the reduced ring's far edge with a rolling billow at its head, a thin torn sheet races to the outer ring's; only then does it billow up, rise and thin (about 1.8 s), and the stone it covered is left damp, drying by about 3 s.
- **Colour:** Steam's card: cream lit, cool grey in the rolls (a light probe and the noise's troughs), white-hot heart with a peach rim in the head and the first tenth of a second of the blast; never blue. Light: a faint warm `0xffc8a0` on the ball, a pale flash `0xffe2c4` on the hit.
- **Timing:** charge (a churning ball at the staff); flight; the blast's front out in about 0.25 s; white-hot for about 0.1 s; billowing and rising from about 0.3 s; gone by about 1.8 s; damp gone by 3 s.
- **Size from the sim:** the blast's visible reach is the outer ring `rings[2]` (about 2 u on a quick 3-rune throw, 3.1 u on a quick 5-rune, 5.2 u on a full 5-rune charge), centred 0.3 of its radius on.
- **Runes:** 3 a fist-sized ball, a modest jet; 5 a big ball, a long tail, a wide blast with more droplets and a small jolt.
- **Not:** a rock with steam on it; a soft round puff; a flat white disc; smoke or dust; rising steam in flight; blue; a cluster of opaque sprites; rows of dots.

**The checklist** (pass/fail per version), written from the user's notes (the judge brief, `game/shots/tmp/st-judge-head.md`):

1. Reads as hot SCALDING STEAM first (cream-white vapour, grey in its rolls, a hot peach-white core), not smoke, dust, snow, a soft cloud or a white disc, at view 14 and 26.
2. Flight: dead straight and fast; the ball squishes or stretches; the tail streams straight back, long, from about the ball's width, tapering, emergent, not rising.
3. Hot core: the head reads as a hot, glowing, white-cored ball of steam.
4. Landing: a violent directional blast thrown on along the flight (no round stamp, no flat disc), its reach about the outer ring, one blast with a soft edge, enveloping the goblins it hits (drawn over them).
5. Runes: 3 modest; 5 gives awe.
6. Material, not objects: no cluster of opaque sprites, no repeated dots or rings; droplets read as boiling droplets.
7. Aftermath: rises and thins, gone in about 1.5 to 2 s; damp stone fine; no lingering hazard.
8. (added after phase 1, from the coordinator's lesson off the Mud ball: "I don't see the actual mudball in the pictures, just the impact") The ball itself: a clearly visible, solid-reading hot ball at view 14 and 26 (a white-hot core, an orange-pink inner glow, a darker grey rim so it reads on the sand, stretched with speed), the tail streaming straight back off it.

## The candidates

All three share the record hook and the sizes (the ball at 0.95 of the sim rock's radius; the tail `(2.6 + 1.2 n)` u, cut to the distance flown; the blast's reach from `rec.rings`), boiling droplets flung off the ball in flight (lagging it, flying out sideways, falling) and thrown on from the end over the splash in low arcs (gone where they land), a faint warm light on the ball and a pale flash on the hit, and a small jolt on big splashes.

- **Mode 0, one ray-marched steam volume:** the head, the tail and the blast are one volume per ball (as the Fireball's gas comet), shaded by a probe toward a light from beyond the line and by the noise's troughs (cream lit, cool grey in the rolls), white-hot in the head's heart with a peach glow. The tail is as wide as the head where it leaves it, tapering, its noise fixed in the world and drawn out along the line. The blast: a plume thrown on along the line from the end, widening forward, its running head a rolling billow; a thin low layer over the reduced ring and a thinner torn sheet racing to the outer ring; then rising and thinning by about 1.8 s; damp stone left behind, drying by 3 s. On the hit it marches the whole box past a body's surface, so it envelops the goblins in it.
- **Mode 1, painted puffs:** the smoke flipbook (`fire-smokeburn.png`) in steam's tones: puffs shed off the head keeping a tenth of its speed (so they lie where it passed), streaked back, shrinking and greying down the tail; the blast puffs thrown from the end to their own spots over the splash, streaked while they run, then swelling, rising and thinning; a glowing head.
- **Mode 2, vapour threads:** a glowing white-hot head trailing threads of vapour left where it passed (fixed in the world), offset round the line and pulled in toward the tail's end; the blast threads flung on along the flight out over the splash, over a low haze of broken soft patches that rises and thins.

Before judging, after a first look: mode 0's blast first landed as a flat round white disc (its outer sheet as dense as its body; thinned to torn wisps, the body made a narrower forward plume) and drew under the goblins (its march stopped a little past a body's surface; now it marches the whole box, lighter behind a surface).

Evidence (`game/shots/fx/`): `stP<m>-strip`, `-close`, `-hit3`, `-hit5`, `-long5` (PNG), and a clip per candidate `tools/spell-fx-review/vid/cb19-steam-m<m>-cand.mp4` (a quick four-rune throw on the goblins).

## Phase 1: the three candidates judged (a fresh Claude judge, Sonnet; blind as X = mode 1, Y = mode 0, Z = mode 2)

The judge's verdicts (condensed from its answer; its words quoted):

- **X (mode 1): weak.** Fails 1 (the landing "small grey cloud puffs... reads as smoke, not scalding steam"), 4 ("a small round cluster of puffs, well short of the roughly 5.2 u radius, and it is not thrown forward"), 5, 6 ("visibly separate puffs, a cluster of sprites"). Biggest problem: "the blast is a small, soft puff cluster. It is not violent and it falls short of the sim radius."
- **Y (mode 0): ok (the low end).** Passes 2 ("thick and long, tapering, and straight"); best coverage ("the blast spans the goblins and hides them, drawn over them"); fails 6 ("a streaky or stacked-cards look"). Biggest problem: "the blast has a hard round rim, with striped patches, so it reads as a flat disc."
- **Z (mode 2): good (the low end).** Passes 1, 2, 3 ("a peach-white glow at the head"), 5 ("the 3-rune throw is modest and the 5-rune one is impressive"), 6 (with a caveat: the streaks "read a little like confetti or sticks"), 7; 4 partly ("thrown forward and over the goblins... a spiky radial burst... by 1.2 s a round soft cloud"). Biggest problem: "the 5-rune blast opens as a stiff radial starburst of straight spikes, and it ends as a featureless soft blob. It is not clearly a thrown, forward jet." Changes: "Replace the radial spikes with curved, turbulent streamers that fan forward"; "Add grey shading and rolling structure inside the cloud, and let it rise in the aftermath"; "Make the droplets rounder, smaller and fewer".
- "Refine Z, with Y as the runner-up. Z is the only version that is a smooth material with a hot core, a long tapering tail and a forward blast that covers the goblins."

**Winner: mode 2** (the knob's default now). Runner-up for the stall rule: mode 0.

## Refining mode 2

### Round 1

Changed (the judge's three asks and the head):
- **The blast's streamers** crowded forward (`ringRay` exponent 2.2), each curling off its own way as it runs (a side drift growing with the square of its run, plus a wobble), ten points each, widest at the running head (steam expanding as it goes), slowing, then lifting; the haze laid along the blast's own rays, crowded forward, more patches and less broken by the noise.
- **Shading:** the haze and the threads grey in the noise's troughs (rolls), cream on its crests.
- **Droplets** smaller, shorter and fewer (`8 + 3n` a second in flight, `6 + 4 r3` on the hit).
- **The head** is now a shaded ball (a new piece kind, `ball`): compressed steam lit cream on top and cool grey toward its rim, its surface roiling and streaming back, an orange-pink glow inside and a white-hot heart, stretched with speed, gone in 0.08 s on the hit. (Additive glows were tried first and washed out to white; a ring of orange-pink read as a hard donut; peach on its own matched the sand.)

Evidence `stR1-*` (with `-long3`, a fully charged three-rune throw).

Judge (Sonnet, fresh): **weak.** "the head and body are pale, flat white with no heat or tonal depth. The ball is not visible as a hot solid, and the blast is a symmetric starburst then a puff instead of a forward-thrown jet." The starburst was named twice in a row, so the stall rule moved the work to the runner-up, mode 0 (the knob's default since).

### Round 2 (mode 0)

Changed: mode 0 gets the round-1 ball as its head (the volume's own head glow off in flight; it washed out); a narrower jet; the volume's noise rounder (less streaked along the line); the low layer and the outer sheet thinned to the sides.

Judge: **weak.** "the head has no hot, solid core. It is a white-grey capsule with no orange-pink glow, no dense white-hot center and no dark rim"; the long throw's blast "a round, flat, striped disc... a stamp". The head named a second time, so the Codex advisor (gpt-6.2-astra, text only, frames attached) was asked for one different technique each. Its answer, condensed: for the head, "expose the white-hot heart through a fold in the steam" (one broad off-centre opening onto an orange-pink bank with a smaller warm-white patch); for the blast, "throw a finite pulse of vapour forward... make density depend on time since the front passed each point", so the jet has a moving back edge as well as a moving nose, and the outer wash arrives quicker in the forward sector, its arrival broken by broad noise.

### Round 3

Changed: both of Codex's ideas (the blast and the outer wash as arrival-time pulses; the head's opening).

Judge: **weak (upper end).** "a clear step up on the head"; biggest problem "the blast is a flat, striped, pale disc of paper-like streak sprites (long5 0.75-1.2 s...). It reads as a stamp or sheet, with no volume, no grey shaded rolls, no forward throw, and no droplets."

### Round 4 and 5

Changed: the volume's noise larger and rounder (billows, not streaks), the jet 1.4x taller, the outer sheet thinner; then (the coordinator, on round 3: the opening "reads like a cut-open bowl or an eyeball at view 26") the head's heat as a soft pink-white glow from within toward the nose, brightest where the roiling steam is thinnest, no edge; the billow at the jet's nose 1.3x bigger and higher (chest-high on the goblins).

Final judge (on `stR5-*`): **weak.** "the head has no hot core and the long-range blast is a flat, pale, paper-like stamp. Together these make it read as a cool grey cloud, not scalding steam." (On the head: the soft glow "was removed outright rather than softened": at game scale it is too faint to see. On the quick hits: "drawn over the goblins and partly hides them, which is good"; the aftermath "thins and is gone by about 1.8 s".)

Final Codex check (gpt-6.2-astra, suggests only): reads well: "the ball separates cleanly from the staff, gains a straight, tapering wake... Its weight and speed come through in just a few frames. The five-rune hit spreads visibly wider than the three-rune hit... Both clouds pass in front of the central goblin, then lift and thin." Its three asks: a boiling surface on the head (rolling noise displacing the edge, two or three cream folds, a broader white-hot opening with the peach on one side); the blast spending its momentum forward before it climbs, with no "ruler-straight right edge" on the close shot's plume; a few droplets made legible at game distance (wider, separated, a rounded glinting tip with a darker underside). "I see no blue cast, in-flight rise, concentric rings, round floor stamp, or under-goblin layering."

After it: the jet's end made soft (reaching furthest on its axis and low down) and the hit's box made taller and longer; the straight edge in the close shot did not change, so its cause is still open (below).

## Final state

`3d.missile.steam.mode` = **0** (the ray-marched volume with the `ball` head piece). Modes 1 and 2 stay behind the knob. Clips: `tools/spell-fx-review/vid/cb19-steam-3-hit.mp4`, `cb19-steam-5-hit.mp4`, `cb19-steam-5-long.mp4` (rendered on round 5's code), and one per candidate (`cb19-steam-m<m>-cand.mp4`).

## Open issues

- **The head's heat does not read at game scale** (named in every round). Tone mapping washes additive glows white, peach matches the sandstone, a hard-edged warm patch reads as a donut or an eyeball, and a soft one vanishes. Untried: a darker, warmer grey rim (more contrast round a smaller hot core), or the hot core as an emissive piece drawn after tone mapping.
- **The long throw's blast still reads flat from the far camera.** It reads better than round 2's disc, but has little height at view 26.
- **A straight vertical edge on the impact plume in the close shot** (view 7, 0.35-1 s, on the goblins). It is neither the jet's end nor the box's face (both changed with no effect); suspect the depth march past a goblin's surface.
- **Droplets are invisible at views 14 and 26.**
- Cost: two gas calls a step in the volume, about 1.3 s a frame on a big hit on this machine; the damp floor patch exists only in mode 0.

## The user's review (2026-12-03), and round 6

The user, on the page, verbatim: "Looks pretty cool. The steam whirl has some sharp edges, and it moves super quickly (in the reverse direction of the ball) which seems a little weird".

So the look stays, and round 6 changes only those two things:
- **The sharp edges.** The straight vertical cut on the impact plume came from the blast's front. It was laid by arrival time, and where the front slows, that fade is only a few centimetres wide. It is now a broad fade in distance, broken by noise and swept back off the axis and with height. The outer wash's front works the same way, with the hard step past its edge gone. The tail's cut at the launch point is a fade too, and the ball piece's outline is softer.
- **The fast backward churn.** The ball piece's surface noise scrolled back about nine ball-widths a second. The volume's head took its noise from the world, so at 25 u/s the noise raced back over it. Its domain warp also churned fast. Now the head's noise rides with the ball and roils slowly (a separate noise, blended into the tail's world-fixed noise over about one ball length behind it). The tail's noise stays fixed in the world. The warp is slow, and the blast drifts on gently.

Judge (fresh Sonnet, an item per note, on `stR6-*` and `stR6-motion`): **ok**.
- Sharp edges: **pass.** "I found no straight cut on the impact plume... BUILD's plume is a ragged, rounded cloud with soft edges." Its nits: the head's outline is still "a fairly crisp round disc edge" up close, and the tail "ends cleanly rather than fading out fully".
- Fast churn: "CANNOT CONFIRM, leaning PASS... Stills cannot show rotation speed, so a clip is needed to confirm."
- The look kept: "Mostly yes... The cost is a softer, glossier-looking head."
- Biggest problem: still the head's heat, which reads as "a pale, translucent bubble with a faint pink centre".

The three final clips were re-rendered on round 6's code, under the same names.

## The user's second review (2026-12-03), and round 7

The user, verbatim: "Steam looks good, except the steam moves in an unexpected way. First it bursts into a cloud, and then it moves rapidly up and to the left."

At the game camera (from the south, pitched 46°, the throw going right), "up and to the left" is up in the air and back toward the caster. The cause was found in the code first, and then measured in the clip frames.

**Three causes, all in mode 0's blast** (`missile-steam.ts`):
- **The noise blend swept the pattern.** The blast's noise moved between two coordinate frames (`mix(a, b, roll)`, where `roll` rises from 0.2 to 0.8 s after the hit). Each frame scrolled with the absolute clock (`-uClock * 0.8` along the line, `-uClock * 0.6` up). Blending two frames by a weight that changes with time moves the pattern at clock × d(roll)/dt. In the lab (clock about 0.7 s) that was about 0.7 u/s back toward the caster and 0.8 u/s up. In the game, where the clock is the match time, it grows without limit, so minutes into a match it is a flicker.
- **The whole blast lifted as a block.** It rose `gLift = 0.6 smoothstep(0.25, 1.6, i)(0.5 + i)`: 1.3 u in all, at up to 1.3 u/s around 1 s after the hit. The jet also grew 1.8 times taller and the billow 1.6 times bigger, so its top climbed as well.
- **The fade ate the cloud from its thin edge.** The fade subtracted from the density, so the thin, low, forward parts (the outer sheet, gone by 1.1 s, and the low layer) vanished first. That left the dense plume, which sits higher and further back. Over about 0.1 s around 0.75 s, the cloud's weight jumped back and up.

**Measured** on the frames of `cb19-steam-5-hit` and `-5-long`: the centroid of the steam, weighted by how much it whitens each pixel (`game/shots/tmp/st-centroid2.py`). At view 14, about 40 px are one unit across and about 28 px are one unit of height.
- **Before:** at view 14, between 0.7 and 0.8 s the centroid moved 12 px left and 13 px up. That is about 3 u/s back toward the caster and, read as height, up to 4.7 u/s up. From 0.5 to 1.0 s it moved 0.4 u back and about 1.1 u up. At the far camera (long throw), between 1.1 and 1.3 s, it moved about 3 u/s back and 4.7 u/s up. The cloud's top edge climbed about 2.7 u/s.
- **After:** at the far camera, the centroid holds still from 0.9 to 1.3 s and the cloud just thins. At view 14 it drifts 0.2 u back and at most about 0.5 u up over 0.7 s. Most of that drift is the thin edge dropping out of view as the cloud fades. The motion built into the shader is now under 0.5 u/s.

**The fix** (only these lines):
- The blast's noise now has one frame. It moves only with the time since the hit: a 0.25 u drift on along the line that dies out in about 0.1 s, then a slow climb of about 0.12 u/s.
- The lift is `0.22 i smoothstep(0.2, 1.0, i)`, at most about 0.35 u/s.
- The jet's growth in height went from 1.8 to 1.35 times, and the billow's growth from 1.6 to 1.35 times. The jet's width growth went from 1.3 to 1.45 times, so the cloud spreads instead of climbing.
- The fade now multiplies the density, so the whole cloud thins at once. The top and back of the plume start thinning a little sooner than the low forward skirt. Only a small part of the fade is still subtracted, to tear the edge. The outer sheet now fades with the body: it is no longer gone by 1.1 s.
- The cloud now lasts about 0.15 s longer: it is gone by about 1.45 s, where before it was gone by about 1.3 s on the 5-rune tap.

**Judge** (fresh Sonnet, given NEW and PREV crops side by side, the dense frames and the numbers): **pass**.
- "The cloud stays put and billows after the burst": marginal pass. "the cloud sits on the goblins and billows in place... thins over the same spot, with no leftward lurch"; PREV "visibly shifts up and left between 0.73 and 1.0... That is the sweep the user complained about"; on the long throw NEW "stays centred and only thins", where PREV "lifts into a column".
- "The look is otherwise unchanged": pass. "Colour, the burst, the coverage of the goblins, and the ball and tail... match PREV." It "lingers slightly longer" and looks "a touch denser and more uniform in the middle frames".
- New faults: "No pop, no hard edge, no abrupt vanish."
- Biggest remaining problem: "a residual drift of about 0.5-0.8 units/s up and left in hit5 between 0.9 and 1.2 s", which it calls subtle in the frames. It is mostly the thin edge dropping out of view as the cloud fades, so it was left alone, to avoid changing more than the user asked for.

Evidence: `game/shots/fx/stR9-hit5-crops.png`, `stR9-hit3-crops.png` and `stR9-long-crops.png` (NEW above PREV), and `stR7-dense5.png` (frames 1/20 s apart, from 0.2 to 2 s). The PREV clips are kept as `game/shots/fx/prev-cb19-steam-*`. The three final clips were re-rendered on round 7's code, under the same names.
