# Codex on the Water beam, take 2 (Arcane + Water, round combo-5), 2026-12-01

Recipe `arcane,arcane,water/force`; file `game/packages/client/src/view3d/fx/beam-water.ts`. The protocol: three structurally different candidates, an absolute judge on consecutive-frame strips (not stills), then up to six critic rounds on the winner. The previous record is [2026-12-01-codex-beam-water.md](2026-12-01-codex-beam-water.md) (combo-3: six rounds of tube shading that ended in "a solid aqua rod").

## The user's words

- On the concepts: "1 looks most right" (the top-left panel of `docs/reference/spell-concepts/beams/beam-water-1.jpg`).
- On the combo-4 build: "center looks too much like an aqua rod". Verdict: redo.

## Phase 0: spec

**The concept, panel 1:** a fire-hose jet of translucent pale-aqua water from the staff to the goblins, narrow at the hands and a little wider toward the hit; over it a white caustic network (cell-like lines, not parallel streaks) and white breakup along its edges; a big white splash thrown up and back off the goblins in torn sheets and drops; a wet shine on the floor under it.

- **Job:** a held pressure jet that shoves what it holds; the player sees the push land.
- **Silhouette:** a straight jet about the Fire beam's width, a narrow throat at the staff, its edges ragged and changing; a splash thrown back and up off the front of the body and round its flanks. Nothing wider than about twice the beam, held or after release.
- **Movement:** fast. Surface detail races along at beam speed (the Fire beam's gas flows at 12 + 1.5n = 16.5 u/s at its 3 runes); the core faster than the edges; surges (Arcane's pulses) swelling the jet as they race down it; the front travels out at 26 u/s like Fire's; spray and beads torn off the sides carried along and falling; on release the back of the jet flies on out at the water's speed and the last of it falls.
- **Colour:** white foam, pale aqua, teal, deep blue-teal (`#e0f6ff` to `#163a7a`); translucent, so the stone shows through thin places; no glow, never purple.
- **Timing:** launch 0 to 0.2 s (the front out, a burst at the staff), held, release: the water left in the air flies on and drops within about 0.3 s, the wet line dries.
- **Layers:** the jet (translucent body, caustic network, foam, holes, torn edges); beads and spray torn off its sides (particles); the splash at the hit (torn foam films and drops, particles; plus water wrapping the body in the volume candidates); the nozzle burst; the wet floor.
- **Not:** a solid tube or rod (a uniform shaded cylinder), however well lit; a striped ribbon (parallel white streaks); a cloud (the splash must read as liquid, not white fog); Cold or Steam; anything glowing or purple.

**What made the earlier builds fail.** Combo-3 and combo-4 drew the jet as a shaded tube in the line strip: a lit top, a dark underside, a highlight. However it was lit, a tube of constant width with a smooth surface reads as an object, "a solid aqua rod". White streaks laid along it to make it read as water flattened it into "a striped ribbon". Its surface noise did move at about 15 to 19 u/s, but the silhouette and shading stood still, so the eye read a rod.

**Must never:** a solid tube or rod (uniform shaded cylinder); a striped ribbon.

**The checklist for the judge** (pass/fail each, on the consecutive-frame strips):
1. Reads as a forceful jet of liquid water, not a solid aqua rod or a glass tube, and not a striped ribbon.
2. Visibly fast flow: surface detail and breakup travel along the beam frame to frame at a speed comparable to the Fire beam's.
3. Edges alive: torn breakup, beads, spray shed off the sides.
4. Reads as Water (white foam, pale aqua, deep teal), never purple or glowing, not Cold or Steam.
5. The hit reads as a forceful splash thrown back and around the target, which stays visible.
6. Width near the Fire beam's at the game camera; nothing after release wider than about twice the beam; launch and staff end look good.

## Phase 1: three structures

All three share the particles and the floor: beads and torn foam flecks shed off the jet's sides where the water has reached (carried along at 0.25 to 0.6 of the flow, flung 0.6 to 1.8 u/s sideways, falling, 0.3 s), the splash at the hit (torn foam films and drops thrown back and round the body, born once the front has landed), the nozzle burst, the wet line. The flow runs at uV = 14 + 1.5n (18.5 u/s at 3 runes), the core at 1.15 uV and the edges at 0.72 to 0.75 uV; surges every 2 u at 0.95 uV; the front at 26 u/s. The knob `3d.beam.water.cand` switches them.

- **0, the sheet** (in the line strip): the approved spray's sheet (`water-sheet.ts`) narrowed into a held jet: a translucent body (pale aqua at the sides, teal toward the middle, a deep blue core near the staff), the concept's caustic network as ridged noise carried with the water, foam clumps (more at the edges, on the surges, at the hit), moving holes where the floor shows through, torn sides whose width wobbles on each side by its own noise, spray flecks off the sides.
- **1, the hose** (a ray-marched volume, `beam-fire.ts`'s technique): a column of water whose surface ripples (noise in its round coordinates racing at 0.8 uV) and swells with each surge, narrow at the staff; absorbing, so the colour deepens from pale aqua to teal to deep blue with the path through it; white where the surface breaks and on the noise's ridges (the caustic network); a shell of spray flecks just outside it; at the hit the water fans back and up off the body's front and wraps both flanks, the water over the body capped see-through.
- **2, the slugs** (the same volume, another field): a thin continuous stream with slugs of water racing down it every 2.2 u at uV, each a fat blunt-fronted body tapering back into the stream with a foaming collar at its front; the same hit.

Before the evidence the splash's foam particles read as a white cloud in front of the goblin (gas, not liquid), in all three: fewer and smaller foam films (22 + 4n a second, size 0.15, was 50 + 10n at 0.24), more drops (90 + 15n). The hose also got the caustic network (the ridges of its own flow noise, white on the surface).

Evidence: `game/shots/fx/cb5w-P{0,1,2}-{hold14,hold9,launch,release}.png` and `cb5w-P{0,1,2}-pack/`; the Fire reference `cb5-fireref-*` and `cb5-ref-fire-pack/`; combo-4 for comparison `cb5w-R0-*`.

| | Feature speed along the beam (u/s) | Width at the game camera (px, median) | Motion in the middle (`--metrics`, inner) |
|---|---|---|---|
| Fire beam (reference) | 16.5 (gas), pulses 14.9 | 10 (6 to 22; under-counts thin gas) | 0.434 (0.415) |
| combo-4 Water | 15 to 19 (streaks), but the silhouette and shading stood still | 16 | |
| 0 the sheet | core 18.5, edges 13.3, surges 17.6 | 14 | 0.656 (0.608) |
| 1 the hose | core 21.3, edges 13.9, ripples 14.8, surges 17.6 | 22 | 0.548 (0.482) |
| 2 the slugs | slugs 18.5, core noise 21.3 | 12 | 0.689 (0.715) |

(Width: `width.py` from the Steam round, the longest run of pixels departing from the floor in columns a third of the way along.)

**My own read (no judge yet):** the sheet reads most like the concept: translucent aqua with a moving caustic network, holes where the stone shows through, torn edges and flecks; at the game camera it's pale and thin. The hose is the most forceful, but its white surface foam is heavy enough to tip toward whitewater or frost, and it's the widest. The slugs read as blobs on a thread (Cold's "separate shots on a thread" lesson), as feared. All three move faster than the Fire beam by the motion metric. The hit still reads more as a white burst in front of the goblin than as water wrapping it.

Codex was out of quota overnight; the judge ran on 2026-12-02 at 7:37 AM (Codex `gpt-6.2-astra`, fresh, labels shuffled: A = slugs, B = sheet, C = hose; prompt `tmp/water5/j1.txt`).

### The phase-1 judge (Codex), verbatim

| At the game camera | Verdict | Biggest problem |
|---|---|---|
| **A** (slugs) | **Ok.** The narrow stream visibly drives into a splash, and you can follow a surge from the staff to the goblin. | The swells are so round and evenly spaced that the held jet starts to look like beads on a line. |
| **B** (sheet) | **Weak.** The branching white foam reads as water, but the jet has the silhouette of a flat strip. | The foam pattern moves convincingly while the broad, parallel sides make the water underneath look flat. |
| **C** (hose) | **Weak.** The impact has force, but the long aqua center brings back the art director's rod complaint. | The center keeps nearly the same thickness from staff to hit. Most of the visible change happens in the froth around it. |

| Checklist | A (slugs) | B (sheet) | C (hose) |
|---|---|---|---|
| 1. Forceful liquid jet | Pass. A continuous stream connects the swells, and each swell changes the jet's outline. | Fail. The white markings branch, but the broad face and straight sides still read as a ribbon. | Fail. The dense, uniform shaft reads as a froth-covered aqua rod. |
| 2. Fast flow | Pass. At view 14 the swells advance roughly 19 pixels per hold frame. Fire's bright surges advance about 15. | Pass. Recognizable white foam patches travel roughly 18 pixels per frame toward the hit. | Pass. The foam detail advances roughly 15–17 pixels per frame. |
| 3. Live edges | Pass. The edges pinch and flare, with little drops breaking clear of the stream. | Pass. White tongues tear away from both edges. | Pass. Beads and ragged foam separate from both sides of the shaft. |
| 4. Water | Pass. Pale aqua shows through white foam without a glow. The middle could use more deep teal. | Pass. | Pass. The center is milky, but the wet fringe and distinct drops still read as water. |
| 5. Hit | Pass. The narrow jet fans up and back at contact. The goblin's outline remains readable beyond the white splash. | Pass. | Pass. The foam covers part of the torso, but the shove is clear. |
| 6. Width, release, launch, staff | Pass. The first compact swell gives the launch a distinct head, the staff keeps feeding a narrow stream, and the released tail thins to flecks within Fire's width range. | Fail. The beam emerges from the staff at nearly full width with a squared-off leading edge. | Fail. The blunt launch and thick, constant-width staff connection look heavy beside Fire. |

Ranking A, B, C. "Take a few of B's branching white highlights and stretch them downstream across A's swells to break up their round outlines. Borrow just enough of C's aqua center to keep water visibly flowing through A's narrowest gaps."

**The pick: the slugs (2) win; the sheet (0) is the runner-up.** The judge's word surprised me (I'd feared exactly its biggest problem, beads on a line), but I agree on the reasons: it's the only one near Fire's width (12 px against 10), its silhouette changes as the slugs pass, and like Fire it's a thin line carrying visible surges. Phase 2 has to break up the beads.

## Phase 2: refining the slugs

Every judge is a fresh Codex `gpt-6.2-astra` call with no history (prompts `tmp/water5/j<n>.txt`, built by `mkjudge.sh`); the critic is `gpt-6.1-terra` (`c<n>.txt`, built by `mkcritic.sh`). Evidence per round: `game/shots/fx/cb5w-R<n>-{hold14,hold9,launch,release}.png` and `cb5w-R<n>-pack/`.

| Round | Critic said | What I built | Kept? | Speed (u/s) | Width (px, game camera) | Motion (inner) | Judge |
|---|---|---|---|---|---|---|---|
| P2 (phase 1) | | the slugs as built | | slugs 18.5 | 12 (Fire 10) | 0.689 (0.715) | **ok**, 6/6 pass |
| R1 | 1. turn the slugs into irregular surges within a continuous jet (gaps from half to three-quarters of the width, swells lower and longer, uneven); 2. stretch the caustic noise along the flow (axial scale 1.6/2.2 to 0.9/1.2), foam on the surges only where the noise breaks, more teal (depth threshold 0.12 to 0.08); 3. move the splash onto the body (+0.35 u), fewer foam films (14 + 3n), a thinner foam floor in the splash | all three | 1 no (reverted in R2), 2 yes, 3 partly (+0.12 u, particles +0.15) | 18.5 | 19 | 0.608 (0.554) | **ok**, fails 1, 5, 6 |
| R2 | (no critic: my revert of R1's change 1) | the phase-1 slugs back, each slug its own size (0.7 to 1.15) and tail length (0.18 to 0.6), so they don't read as beads; R1's 2 kept with the surge foam at 0.6; the splash at +0.12 u | | 18.5 | 11 | 0.671 (0.689) | **ok**, fails 1, 6 |

**R1 judge (verbatim, extracts):** "ok. At the game camera, the moving foam and splash make the spell recognizable as pressurized water. The pale aqua center holds its shape so evenly that the exposed ends look cut square." 1 fail: "the center keeps two parallel sides. The blunt front at 0.10 s and the detached tail at 1.50 s make it read as a solid length of aqua." 2 pass: "surface detail advances about 15 pixels per frame at view 14 in both beams." 5 fail: "the densest white foam sits directly over the struck goblin." 6 fail: "At 0.05–0.15 s, a flat-ended segment lengthens from the staff with little visible change in its leading edge." Biggest problem: "The foam travels convincingly, but the silhouette of the water beneath it barely changes. Let one broad swell of teal water travel down the shaft and curl into foam at its leading edge."

**R2 judge (verbatim, extracts):** "ok. At the game camera, the splash sells the force of the hit, but the smooth aqua span between staff and goblin still looks too much like a rod." 1 fail: "The shaft keeps an even thickness between rounded swells. The long run at 4 s makes the rod shape especially clear." 2 pass: "an aqua crest advances about 16–18 pixels per frame. Fire's bright crest advances about 15." 5 pass: "Its head and raised arm stay visible at the forward edge, though foam covers much of its torso." 6 fail: "0.05–0.10 s, when a blunt aqua stub extends from the staff with little sense of pressure building or breaking free." Biggest problem: "The foam carries nearly all the liquid character. Between crests, the jet's middle has two smooth, parallel edges that the eye can follow for too long."

**Where I disagreed:** R1's critic made the thread thicker to hide the beads; at the game camera that brought back the hose (19 px, the rod), so I reverted it. The splash moved 0.35 u onto the body covered the goblin in white (R1's 5 fail), so it sits at +0.12 u now. Note the judges' noise: the phase-1 slugs passed every item, while R2 (the same silhouette, slugs varied) failed two. The jet item has failed on essentially the same problem twice (R1 "the silhouette of the water beneath barely changes", R2 "two smooth, parallel edges"), so **the plateau rule applies after R2**: I asked the advisor for a different approach.

**The advisor:** Codex hit its usage limit again at 8:16 AM ("try again at 12:37 PM"). Per the user's instruction, from here on the advisor, critic and judge calls are Claude agents (a fresh agent per call, the same prompt text and images); each verdict below says which.

### The advisor's approach: the breaking jet (Claude, Opus, standing in for Codex)

Prompt `tmp/water5/adv.txt` with `adv.imgs`. Its diagnosis: "Every try so far has kept the jet's width the same along its length... The eye reads a constant-width body with mirror-image edges as an object. Concept panel 1 does something different. Its silhouette tells a story along the beam: a tight, glassy throat at the hands that widens and comes apart toward the goblin." The approach: one volume that widens from a glassy throat (0.32 of the jet's radius) to a torn plume (1.3) as a real jet breaks up; each side's edge its own slow travelling swell (never parallel); tearing, spray and foam growing with the breakup; streak noise about 1 u long racing at 1.15 (core) and 0.7 (edges) of the flow; irregular surge events every 3.5 u; broken white glint dashes on the throat's upper side at 1.25 of the flow (Water's answer to Fire's white-hot core); the throat kept see-through; a launch with a white kick at the staff, a taut throat thickening over 0.15 s and a ragged mushrooming head; the wet floor widening with the jet. Built as candidate 3 (`3d.beam.water.cand = 3`), the slugs kept behind the knob as the fallback. Two bugs on the way: the kick puff filled the whole box with white after 0.06 s (a `0 > negative` test), and normalising the breakup by the beam's length made a long beam with nothing to hit a thin even line (now fully broken up by 6 u).

| Round | Critic said | What I built | Kept? | Speed (u/s) | Width (px) | Motion (inner) | Judge |
|---|---|---|---|---|---|---|---|
| R3 | (the advisor's approach) | the breaking jet | yes | core streaks 21, edges 13, glints 23, surges 17.6 | 16 | 0.483 (0.428) | Claude: **ok (leaning weak)**, fails 2, 4, 6 |
| R4 | Claude critic (Opus): 1. the hit a hollow crown open in the middle (the body seen through, cap 0.35), the jet narrowing into the contact; 2. a teal middle (depth twice as fast, the far foam on the outside only), the plume narrower (1.3 to 1.05); 3. the released water falls (7 u/s²) and tears, and past 6 u with nothing to hit it falls apart; the kick held 0.1 s | all three; plus foam knots on the surge events and the glint dashes lengthened (they'd have strobed: 0.6 u wavelength against 0.78 u a frame) | | as R3 | 14 | 0.56 (0.526) | Claude: **weak**, fails 2, 4, 5, 6 |

**R3 judge (Claude, verbatim extracts):** "ok (leaning weak). It reads as a pale, broken-up spray of water, not a rod. But the flow barely moves frame to frame next to the Fire reference, the launch has no moment, and the colour is pale cyan-white with no deep teal core." 2 fail: "In both hold strips I can't track any feature travelling along the beam over 1/30 s steps. The texture shimmers and reshuffles in place." 4 fail (strict): "the dense blue/teal middle the card asks for is missing... sits close to Cold's frosty pale." 6 fail: "There is no burst at the staff. A white splash appears at the goblins at t=0.05, before any water has left the staff." Biggest problem: "the jet doesn't visibly rush... it reads as a static textured spray band rather than a forceful pressurised jet."

**R4 judge (Claude, verbatim extracts):** "weak. At the game camera Candidate A is a faint, pale, frothy streak on the sand. It is no longer an aqua rod, but it has far less punch and visible speed than the Fire reference." 2 fail: "the foam clumps and specks change shape and flicker more or less in place. I can't follow any feature travelling down the beam." 4 fail: "at the game camera the deep teal middle is almost gone... Only the close view shows a teal core." 5 fail: "a dense white foam puff sitting on the goblin." 6 fail: "The launch has no moment... While the beam runs, the staff end is a thin, plain start with no muzzle." Biggest problem: "the beam has no visible fast travel and no contrast."

**The plateau, again:** the same biggest problem twice (no feature visibly racing down the jet), and R4 didn't improve on R3. The advisor has been used, so per the protocol I stopped tuning and finished with the best I had. Note on the white thing at the goblins at 0.05 s: the Fire reference shows the same at 0.05 s; it's the host's impact as the sim's line arrives (it reaches in 0.1 s, before the water's front), not this file, so I left it.

### The final pick (Claude judge, three-way, labels shuffled: A = R4, B = R2 the slugs, C = R3)

Prompt `tmp/water5/j6.txt`. Verbatim extracts: A (R4) "**ok.** At the game camera it reads as a pale aqua jet that widens from the staff into a white burst on the goblin. It is the right shape, but it looks quiet next to the reference." Passes 1, 3, 4 (marginally: "the dense deep-teal middle is barely there"); fails 2 ("the surface breakup reshuffles in place; there is no feature you can follow down the beam"), 5 ("a soft white foam ball sitting on the goblin and half hiding it"), 6 ("the launch has no moment... the staff end is a thin, plain start"). B (the slugs) "**weak.** ... like beads on a string, more than a hose jet"; fails 1, 2, 5, 6. C (R3) "**ok.** ... closest to the concept's hose jet at the game camera. It is still slow-looking and pale"; fails 2, 5, 6. Ranking C, A (very close), B.

**The final build is R4, the breaking jet** (the judge ranked R3 a hair ahead, but R4 keeps what R3 lacked: the teal middle, the narrower plume, the released water falling and tearing, and a long beam with nothing to hit breaking up past 6 u). The slugs stay behind the knob `3d.beam.water.slugs` (default 0) as the runner-up; the sheet and the hose are removed. Final evidence: `game/shots/fx/cb5-water-final-pack/`, `cb5-water-final-{hold14,hold9,launch,release}.png`, `cb5-water-final.mp4`.

| Final | Speed along the beam (u/s) | Width (px, game camera) | Motion (inner) |
|---|---|---|---|
| Fire beam | gas 16.5, pulses 14.9 | 10 | 0.434 (0.415) |
| Water, breaking jet | core streaks 21.3, edges 13, glint dashes 23, surge events 17.6 | 14 (about 5 at the staff, wider toward the hit) | 0.56 (0.526) |

**Verdict: ok, failing the checklist on speed (2), the hit (5) and the launch (6). Not a pass.**

## Lessons

- **Codex and Claude judges aren't one scale.** Codex called the phase-1 slugs "ok" with every item passing; a Claude judge later called a near-identical build "weak, beads on a string". Compare builds only within one judge's call (as the final three-way did).
- **A widening, breaking jet beats a constant one** for the rod problem: no judge has called the breaking jet a rod or a ribbon. Constant width, however decorated (ripple, slugs, foam), read as an object.
- **Speed has to be trackable, not just present.** The noise moves at 13 to 23 u/s, faster than Fire's gas, yet every judge of the breaking jet said it "reshuffles in place". Streaks about 1 u long moving 0.6 to 0.8 u a frame give the eye no single feature to follow; Fire's bright pulses are isolated, high-contrast and spaced well apart. The next move would be isolated bright knots (foam or glint) racing down the core, spaced more than 2 u apart, with real contrast against the water.
- **The hit as a white mass in front of the goblin** survived every round, including a hollow crown open in the middle; the splash field is a smooth blob shape however it's hollowed, and needs thrown sheets or arcs, not a fan ellipsoid.
- **On this machine, `npm run fx-sheet -- --jobs` from PowerShell loses `--jobs`** (it took the path as a recipe); run `node scripts/fx-sheet.mjs --jobs ...` directly.

## Prompts

`C:\Users\mvikj\.claude\jobs\a5eb47ce\tmp\water5\`: phase-1 judge `j1.txt`; critic R1 `c1.txt`; judges `j2.txt` (R1), `j3.txt` (R2), `j4.txt` (R3), `j5.txt` (R4), `j6.txt` (the three-way); advisor `adv.txt`; critic R4 `c3.txt` (history `h3.txt`). Answers beside each (`.md` for Codex; the Claude agents' answers are quoted above).
