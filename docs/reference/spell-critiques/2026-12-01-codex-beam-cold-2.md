# Codex on the Cold beam, take 2 (Arcane + Cold, round combo-5), 2026-12-01

Round combo-5 rebuilds the Cold beam (`game/packages/client/src/view3d/fx/beam-cold.ts`, recipe `arcane,arcane,cold,cold/force`) under the new beam protocol: three structurally different candidates first, then refinement judged by an absolute Codex judge on consecutive-frame motion strips, against the Fire beam as the accepted reference. The previous record is [2026-12-01-codex-beam-cold.md](2026-12-01-codex-beam-cold.md).

## Spec

- **Job:** a held beam that freezes what it holds; the player sees who is freezing whom, and that the target is being frozen.
- **Silhouette:** a narrow line of streaming cold from the staff to the target, near the Fire beam's width, with frost bursting over the body at the end.
- **Leading element:** Cold dominates the look; Arcane gives only the straight held line, its timing and travelling pulses.
- **Movement:** fast and pressurised along the beam (the Fire beam's bar); the core itself flows; frost forms and is torn off by the flow; flakes stream along and settle; mist sinks. Nothing on the beam stands still.
- **Colour:** white core, pale cyan to steel blue (`#ffffff` to `#163e7a`), a dark steel edge for contrast on pale stone. Never Water's blue, never Arcane pink.
- **Timing:** the launch reaches out in about 0.2 s with a burst at the staff; sustain while held; on release the beam goes out within about 0.1 s, frost on the body breaks off and falls, rime melts over about 3 s.
- **Layers:** (1) the moving core and its cold sheath, (2) frost torn off and flakes streaming along, (3) mist sinking, rime on the floor, frost over the body.
- **Not:** an ice object (rod, sword, lance with facets); static crystals stuck on the beam; a solid unchanging centre; a Water jet; Arcane pink; Steam (mist rises there; here it sinks).

**Why the earlier builds failed.** The combo-3 rod (r8) was an ice object: "a solid ice sword". The combo-4 build (n4: a hairline of light with frost feathers on fixed roots, growing and shedding) was judged by stills, where a feather that grows and sheds looks the same as a still one; in motion the feathers sat in place and the core was a flat steady line. The user: "static ice crystals looks ridiculous on a beam. Center just looks solid instead of any sort of interesting dynamic effect"; "Frost looks awful".

**Must never:** static crystals along the beam; a solid, unchanging centre; an ice object.

**Checklist for the judge** (pass/fail each, on the consecutive-frame strips):
1. Reads as a beam of cold energy, not an ice object (no rod, sword or lance silhouette).
2. Nothing static on the beam: the core and its frost visibly move/change frame to frame.
3. The centre is not a solid flat band; it has internal motion and depth.
4. Reads as Cold (white, pale cyan to steel blue; frost, snow, sinking mist), never Water, never Arcane pink.
5. The hit reads: frost spreading over the target, which stays visible.
6. Width near the Fire beam's at the game camera; nothing after release wider than about twice the beam; launch and staff end look good.

## Phase 1: three structures

All three dropped the combo-4 feathers and the staff crown; each keeps the shared layers (frost torn off the beam's edge and carried along it, sinking mist, settling flakes, rime, the hit's powder and slivers, crystals growing over the body). They are switchable by the knob `3d.beam.cold.cand` (`--knobs 3d.beam.cold.cand=N`).

- **0, vapour** (`ColdVolume`): the Fire beam's technique in Cold's material. A ray-marched box along the beam; a sheath of freezing vapour whose cross-section turns as it streams out (helical streaks at 19 u/s), dense white and pale cyan thinning to steel blue at its torn edges; a veil of mist hanging under it; a white core thread flickering down the axis (28.5 u/s), pulses of light (23.75 u/s); a launch front at 30 u/s with a puff at its head; a churning knot at the staff; thin frost vapour over the body. Snow powder streams in it (the blizzard's particles at a quarter rate).
- **1, blizzard** (`CORE_B` strip + `STREAM` particles): a thin core with streaks of light racing through it (18 u/s) in a cyan glow, a torn steel edge; around it 580 grains a second of snow and ice dust racing out at 15 to 26 u/s in a tight spiral, bursting over the body at the hit.
- **2, frost front** (`FRONT_C` strip + `BLOWN` particles): pulses of freezing light racing down a thin core (26 u/s, one every 0.26 s); behind each, frost feathers grow along the core in 0.05 s, then are torn off and blown forward as powder until the next pulse; a puff of snow powder at each pulse head.

Evidence: `shots/fx/cb5c-{A,B,C}-{hold14,hold9,launch,release}.png` (A = vapour, B = blizzard, C = frost front here), the Fire reference `cb5c-REF-*`.

**The absolute judge** (`gpt-6.2-astra`, shown as A = frost front, B = vapour, C = blizzard), verbatim:

| Candidate | Verdict at view 14 | Single biggest problem |
|---|---|---|
| frost front | **Weak.** The ice spray marks the goblin, but the shaft nearly disappears against the sandstone. | The most visible moving feature is a flat-ended translucent sleeve sliding along a hairline. It exposes the shape of the effect and gives the cast little sense of pressure. |
| vapour | **Ok.** A compact puff leaves the staff, stretches into a continuous blue-white jet, and carries visible pulses into the hit. | The grey-blue haze softens the white core. The pulses travel fast enough, but they lose definition inside the mist. |
| blizzard | **Weak.** The connection is easy to trace, but the intertwined blue-white strands give it the silhouette of a taut cable. | The strands shift while the cable keeps almost exactly the same thickness. At game scale, that motion reads as a shimmer along its surface. |

| Checklist | frost front | vapour | blizzard |
|---|---|---|---|
| 1. Beam of cold energy | Fail. Faint shaft with a hard-edged sleeve. | Pass. A continuous jet with a rolling edge. | Fail. The tight braid reads as a held object. |
| 2. Core and frost move | Fail. The sleeve advances and flecks shift, but the underlying line looks fixed. | Pass. Bright swells advance roughly a sixth of the staff-to-target gap per hold frame. Powder shifts around them. | Pass. Strand crossings and flecks visibly shift between frames, especially in view 9. |
| 3. Centre has motion and depth | Fail. The paving shows through a flat strip. | Pass. Bright pulses show through denser and thinner patches of vapour. | Fail. At view 14 the crossings flatten into one uniformly narrow strip. |
| 4. Reads as Cold | Pass. | Pass. Blue-white powder, low mist, and rime read as freezing air. | Pass. |
| 5. Frost spreads over a visible target | Fail. The goblin flashes pale by 0.05 s, ahead of the visible beam front. The held spray stays on its near side. | Fail. Contact is clear and the goblin stays legible, but the frost plume hangs in front of it. Body coverage never visibly builds. | Fail. Shards mark the contact point. |
| 6. Width, release, launch, staff end | Fail. The launch has a square edge and the running staff end is faint. | Pass. Width is close to Fire's at view 14. The launch has a distinct head, the staff keeps feeding it, and the release leaves a narrow rime trail. | Fail. Thin strands emerge from the staff with little visible launch accent. |

Ranking: vapour > blizzard > frost front. **Winner: the vapour volume** (my own read agrees: the only one that reads as a beam with a body; it is pale and a little milky). **Runner-up (fallback): the blizzard.**

## Phase 2: refining the vapour

Metrics on the phase-1 vapour pack (`shots/fx/cb5c-A-pack/`, game view): motion in the middle 0.195 (inner 0.125) against Fire's 0.434 (0.415); contrast 0.027 against Fire's -0.014; peak cover 5.3 % against 3.5 %.

| Round | What the critic said, in a line | Built | Kept? | Motion (vapour / pulses / core, u/s; Fire 16.5 / 14.9) | Judge |
|---|---|---|---|---|---|
| 1 | Composite the core after the vapour, only partly dimmed by it, thinner between pulses and swelling at them, pulses slower and spaced like Fire's; central density down 40 %; remove the under-beam veil and most floor mist; frost building over the body over 0.35 s and the front landing with the sim | All of it in `VOL_FRAG` (core radius 0.025 to 0.06 u, pulses 16 u/s every 1.6 u, glow 18 per u, dimmed only 30 % by vapour); veil off; mist particles at a quarter; the hit's envelope growing over 0.35 s from contact, half as dense; the front at 70 u/s (it lands with the sim's 0.1 s). Not from the critic: the rime (the pale smear under the beam, found by `--off arcane.cold.rime`) narrowed to 0.09 + 0.012 n half-width | Kept | 19 / 16 / 28.5 | **Weak** (see below) |

The critic (`gpt-6.1-terra`) couldn't open the code (its working folder was the evidence folder, fixed after); its targets were still usable.

**The judge on round 1** (fresh, no history), verbatim: "**A — weak.** At the game camera, the hit says 'freezing,' but the shaft looks like a length of ice held against the goblin. It lacks the pressure of the accepted Fire beam." Checklist: 1 fail ("The thick, nearly continuous blue-white silhouette reads as an ice rod."), 2 pass ("The white swells travel part of the gap to the next swell each frame, and the flecks along the edge change."), 3 fail ("At view 14, the swells look like highlights sliding over one solid surface."), 4 pass, 5 fail ("most of the frost forms a fan on its near side. At 0.05 s its body already flashes white while the beam tip is still short of it."), 6 fail ("The blunt tip covers roughly two-thirds of the distance by 0.05 s, with little visible burst at the staff."). Biggest problem: "The travelling highlights are too close in value to the shaft beneath them. At player distance the eye follows the rod's outline more easily than it follows anything moving down it."

The verdict fell (ok to weak) after a round, so by the plateau rule I stopped tuning and asked the advisor for a different approach. (Two judges on near-identical builds disagreeing by a grade also says the judge's variance is about a grade; I treat single verdicts with that in mind.)

The body flashing pale at 0.05 s is not the beam's: the sim's beam lands at once while the view's line grows over 0.1 s (`arcane.ts` LIFE.grow), and the game's own Chilled look (`body-frost.ts`) starts then. `beam-cold.ts` can't move it.

**The advisor** (`gpt-6.2-astra`, once), in short: "Make the width of the beam travel." A straight two-pixel glacier-blue thread; on it, every 0.2 s a gust riding out at 12 u/s with a white head, opening to one side behind it, a dense blue-grey patch in its widest part ("the dark is inside the moving gust, where it can put the white head in relief"), tearing into wisps and sagging, the stone showing again before the next gust. Delete the continuous column, the along-shaft particles and the rime's floor line. Risks: "Identical wakes will read as a row of bolts"; "Fine noise will average back into a sleeve at view 14". (Full answer below.)

| Round | What the critic said, in a line | Built | Kept? | Motion (u/s; Fire 16.5 / 14.9) | Judge |
|---|---|---|---|---|---|
| 2 (advisor) | The advisor's gusts on a thread | Candidate 3: the thread and the gusts' white heads in a strip (`THREAD`); each gust's body in the volume (`uMode = 1`), opening to one side, its dark patch, its own tear noise moving with it. The first render read as tiny arrowheads on a wire, so I made the heads soft across (not pointed), the gusts larger and denser, and let the column itself swell with each gust (radius 0.4 to 1.25 of the old one) rather than vanish to the thread; gusts every 1.7 u (not 2.4) at 14 u/s. I kept the rime line (the concept's) and the torn flakes at 40 % | Superseded by round 3 | gusts 14; thread static | **Weak**: "the blue puffs visibly travel toward the goblin, but the thin line between them barely changes. The spell reads as separate shots on a thread." Biggest problem: "All the obvious motion belongs to the puffs. At game distance, the core itself never looks like cold energy rushing from staff to target." |
| 3 | Put the motion inside a continuous volume core: a broad core of advected energy on the same wave as the width, white where high, dark steel where low; a continuous width wave (radius 0.72 to 1.25 R, never a bare thread), no separate gust silhouettes; a stronger star at the staff and the core reaching it | All three as given (`energy` = 0.65 wave + 0.55 noise; core radius 0.3 to 0.5 R; the low-energy core absorbs as dark steel; the thread strip hidden; star radius 0.12, glow 1.8) | Kept | swell wave and core energy 14; vapour noise 19 | (below) |

**The judge on round 3** (alone), verbatim: "**A — weak.** At the game camera, the hit and the rime on the paving sell Cold. The shaft reads as a soft blue-white cord with bulges running along it, so it lacks the pressure of the Fire beam." Checklist: 1 fail ("The continuous blue-grey outline gives the shaft a cord-like silhouette even as the white pulses travel."), 2 pass, 3 fail ("Each crest fills most of the shaft's width... it looks like the whole cord thickening."), 4 pass, 5 fail, 6 fail ("The launch jumps about two-thirds of the gap in 0.05 s with a blunt cap. During the hold, the staff end looks like the cut end of the cord."). Biggest problem: "The travelling pulse takes up the whole cross-section. The top-left concept keeps a narrow white core visible through each flare."

| Round | What changed | Kept? | Judge |
|---|---|---|---|
| 4 (mine, no critic: the judge's note was specific) | A narrow white thread always visible inside the core, the energy lighting a narrower halo round it; the column tapering from the staff (radius 0.3 to 1 of full over 0.9 u) so the staff end isn't a cut cord | Taper kept; thread reverted | **Weak** (in a three-way judging, below) |

Because single verdicts swung by a grade between near-identical builds, I then judged rounds 1, 3 and 4 together, absolute, shuffled (A = round 3, B = round 4, C = round 1), verbatim:

- "**1. C — ok.** At the game camera, the narrow white streaks shift through the blue mist and bunch into brighter pulses. It reads as a stream of freezing cold. **Biggest problem:** the hit stays a fan of chips on the near side of the goblin. The freeze never visibly takes hold across its body."
- "**2. A — ok.** A has the clearest forward motion. Over successive hold frames, you can follow a white pulse roughly a third of the way to the previous pulse's position. **Biggest problem:** the pulses are soft, rounded, and evenly spaced. The shaft looks like successive puffs of cold air, with most of the frost detail at the far end."
- "**3. B — weak.** The mist moves, but at game distance the eye settles on a straight silver filament that looks much the same across all seven hold frames. **Biggest problem:** the centre looks stationary while the effect around it is running."
- All three failed item 5 and item 6. On 6: "The decisive launch frame is 0.05 s. Fire has built a bright, compact head about a quarter of the way to the goblin. All three Cold beams already span roughly two-thirds of the gap."

So a fixed thread reads as a static filament whatever surrounds it (round 4, and the combo-4 build before it); round 3's moving core stays.

| Round | What changed | Kept? | Judge |
|---|---|---|---|
| 5 (mine, from the three-way verdict) | Round 3's core back; the crests' spacing wanders (the wave's phase bent by slow noise that rides with it), so they aren't even puffs; the launch front back to 28 u/s (it had been 70 to land with the sim; Fire's is 26), so a compact head leads out; the frost on the body denser (absorption 6, was 2.5; envelope 1.5) and the slivers fanning back toward the caster halved and slowed | Kept | **Ok** (below) |

**The judge on round 5** (A = round 1, B = round 5, shuffled), verbatim: "**1. B — ok.** At the game camera, you can follow a white pulse from the staff toward the goblin. That gives the beam pressure. The pulses are soft enough that it still looks more like packed snow than cutting frost." / "**2. A — weak.** Cold reads at the impact, but the held span looks like a rigid silver strip."

| Checklist | round 1 | round 5 |
|---|---|---|
| 1. Cold energy beam | Fail. The straight silver edges give it a rod silhouette. | Pass. The shaft swells and narrows as each pulse travels. |
| 2. Core and frost move | Pass. | Pass. White crests move roughly a third of their spacing per frame, visible in view 14. |
| 3. Centre motion and depth | Fail. At game scale the fine streaks merge into one flat highlight. | Pass. Bright crests and blue-grey troughs stay distinct in motion. |
| 4. Reads as Cold | Pass. | Pass. Powder-white pulses, steel-blue shading and ground rime sell cold. |
| 5. Frost over a visible target | Fail. | Fail. The early frosting is especially clear against the short launch. The goblin stays legible, but there's little visible spread when the pulse arrives. |
| 6. Width, release, launch, staff end | Fail. | Pass. A compact pulse forms at the staff and advances through 0.15 s. Held width is close to Fire's, and the visible release leaves a thin trace. |

Round 5's biggest problem: "the shape of the pulses. Each has nearly the same smooth, rounded outline. The motion works, but the beam needs some of the ragged, flaking edge already visible at the hit."

| Round | What changed | Kept? | Judge |
|---|---|---|---|
| 6 (mine, at the round-5 judge's item 5) | Each crest landing on the body makes the frost over it flare and spread (the hit envelope scaled by 1 + 0.3 × the crest's arrival); the frost over the body a little more covering (alpha cap over the body 0.55, was 0.4) | Kept, **unjudged**: the Codex judge call failed on the account's usage limit ("You've hit your usage limit... try again at 4:36 AM") | none |

My own read of round 6 against round 5: the hit now visibly throbs over the goblin as each crest lands, and the goblin still shows through. If it reads as covering the body too much, put the cap back to 0.4 (`float cap = mix(0.95, 0.55, onBody)` in `VOL_FRAG`).

### Closing the round with Codex (2026-12-02)

Codex was back in the morning. Every judge below is `gpt-6.2-astra`, fresh, with the Fire reference, the concept and the judge prompt below (its release line corrected to "1.1 to 1.6 s every 0.1 s (the beam lets go at about 1.4 s)", `tmp/cold-judge-head-r6.txt`), two builds side by side as the round-5 judging was; the critic is `gpt-6.1-terra` (`tmp/cc1.txt`, `tmp/cc2.txt`).

**The judge on round 6** (`tmp/j8`, A = round 6, B = round 5), verbatim: "**A — weak.** At the game camera, the pulses travel quickly enough to sell a held spell, but the shaft looks like a rope of snow powder and the impact hides most of the goblin's torso." / "**B — weak.** The goblin is easier to read through the frost. The shaft still lacks pressure. The eye follows a succession of soft white bulges, and the staff tip gets lost in the first one." Round 6: 1, 2, 4 pass; 3 fail ("Each broad white patch slides along largely intact. Little moves *within* it"); 5 fail ("Frost reaches up the body, but the overlapping white shards swallow the torso at view 14"); 6 fail. Round 5: 1, 2, 4 pass; 3 fail ("The blue shading gives the shaft volume, but the centre repeats the same smooth, filled shape"); 5 pass narrowly ("The head and legs remain readable around the frosted chest"); 6 fail ("Width and release work. The same premature target flash weakens launch, and the running staff tip has little definition"). Round 5's biggest problem: "The pulse motion is fast, but each pulse keeps its soft outline as it travels. At playing distance there's little visible frost peeling off the edges to convey the force of the stream." "**Ranking: B, then A.** Target readability gives B the edge."

So **round 6 was reverted to round 5** (no flare per crest, the body's cap back to 0.4). Round 5 itself fell from ok to weak between two judges: the grade of variance again.

| Round | What the critic said, in a line | Built | Kept? | Judge |
|---|---|---|---|---|
| 7 (finishing round 1) | "Use the existing changing vapour noise to break up both the swell edge and its core" (the jet's density torn harder by the streaming noise, `+ rough * (tear + 0.7 * uMode)`; the core's energy driven by that same noise, `0.48 * wave + 1.15 * n - 0.40`, core radius 0.24 to 0.46 R; gas() sampled once per step before the core); "Give the running staff star its own light budget" (its glow summed and capped apart from the core's, 24 per u, cap 0.8); and torn flakes born at the swell's edge and left behind | The first two as given; **not** the flakes (a particle change risking "strings of small sprites", and the round was short) | **Kept (final)** | **ok** beside round 5 (weak) |
| 8 (finishing round 2) | A thin torn frost coat painted on the body's visible surface (from the scene depth), its front spreading from the contact over 0.38 s; the volume's box taller; the crystals shorter and without their backward fan | All, as given | **Reverted** | weak beside round 7 (ok) |

**The judge on round 7** (`tmp/j9`, A = round 5, B = round 7), verbatim: "**1. B — ok.** At the game camera, the ragged blue edges and travelling white pulses read as a sustained blast of cold. I'd show it as a first pass. **Biggest problem:** the goblin flashes frosty at 0.05 s while the beam head is still near the staff. By the time the beam connects, most of the visible change has already happened." / "**2. A — weak.** The pulses travel, but the smooth silver-white shaft dominates at game distance." Round 7: 1 pass ("A straight stream with ragged edges flowing into contact"); 2 pass ("The crests advance, and the blue wisps change shape between them"); 3 pass narrowly ("Blue folds cut into the white pulses. The layering is clear in view 9 and faint in view 14"); 4 pass ("Powdery edges, angular flakes and low haze sell the cold"); 5 fail ("The head and feet stay readable, but the early flash and later shard fan never resolve into frost spreading from the hit"); 6 pass ("Slightly fuller edges, a readable staff-to-target launch, and a narrow residue through 1.6 s"). (Round 5 in the same call: 3 and 5 fail, 6 pass.)

**The judge on round 8** (`tmp/j10`, A = round 8, B = round 7), verbatim: "**A — weak.** At view 14, the pulses travel quickly, but their soft edges merge with the surrounding powder. The spell reads as a stream of cold air with little pressure behind it." / "**B — ok.** At view 14, the angular chips breaking off at the goblin give the moving shaft a recognizable freezing impact. I'd show it as a first pass." Round 7 here: 1 to 4 pass ("The white interior rolls through the darker edges. At game distance those values still blend together"); 5 fail ("The goblin stays identifiable and the chips show where it was struck. The same early flash undercuts the hit, and the later frames show fragments shedding more clearly than frost spreading over the body"); 6 fail ("Width and release are controlled. The advancing head is easy to follow, but the staff end lacks a distinct bright point driving it"). Round 8: 5 fail ("During the hold, a puff covers the contact point with little readable spread"), 6 fail ("The launch is a blunt puff, and the running beam has a weak attachment at the staff"). Biggest problem with round 7: "The frost appears on the goblin before the beam arrives. That timing costs B the moment when its strongest detail, the breaking ice, should explain what the beam just did." "**Rank: B first, A second.** The deciding difference at game distance is the ice breaking away from B's contact point."

**Where I disagreed.** I left out the round-7 critic's third change (flakes born at the swell's edge): a particle layer is the kind of "string of small sprites" the user rejected, and the first two changes were enough to move the verdict. Round 8 was built as given and lost a grade; its coat read as a puff, and the shorter crystals removed the breaking ice the judge liked best.

**What's left on item 5 is mostly outside this file.** Both round-7 judges name the goblin's frosty flash at 0.05 s first: that is the game's Chilled look (`body-frost.ts`), starting when the sim's beam lands at once while the view's beam grows over 0.1 s and the vapour's head travels at 28 u/s. Delaying the Chilled look to the visible contact (or making the view's front land with the sim) would need a change outside `beam-cold.ts`; it's worth filing.

## Final build and numbers

The final is **round 7** (round 5 plus the torn edge, the noise-driven core and the star's own light; round 6 and round 8 reverted), the stream (`3d.beam.cold.vapour` = 1, the default). Its verdict: **ok** in both judgings, items 1 to 4 pass, **5 fails** (both; mostly the Chilled flash, above), 6 passed once and failed once (the staff end). The final pack and clip were re-rendered from round 7; its strips are `cb5c-R7-*`. The table's last column below is round 6's numbers; round 7 changed only the shading inside the jet and the star, not its speeds or width (its motion in the middle: 0.258, inner 0.19; Fire's 0.434). The round-1 vapour stays behind the knob at 0 as the fallback. The blizzard, the frost front, the gusts' thread and their particles are deleted. Evidence: `shots/fx/cb5-cold-final-pack/` and `shots/fx/cb5-cold-final.mp4` (with `-clip.png`). Every round's strips are `shots/fx/cb5c-R<n>-{hold14,hold9,launch,release}.png`, Fire's are `cb5c-REF-*`.

| | Fire (reference) | Phase-1 vapour | Final (round 6) |
|---|---|---|---|
| Visible features along the beam (u/s) | gas 16.5, pulses 14.9 | vapour 19, pulses 23.75, core 28.5 | crests and the core's energy 14 (spacing about 1.7 u, uneven); vapour streaks 19 |
| On the hold strip at view 14 | a bead moves about a third of the spacing a frame | | the judge: "White crests move roughly a third of their spacing per frame" |
| Width at the game camera (640 px frame, view 14) | about 15 to 20 px | about the same | about 15 to 20 px, swelling and narrowing with each crest |
| Motion in the middle (`--metrics`, game view) | 0.434 (inner 0.415) | 0.195 (inner 0.125) | 0.248 (inner 0.211) |
| Contrast | -0.014 | 0.027 | 0.046 |
| After release | | a thin rime line | a thin rime line and a few crystals falling at the body; nothing wider than the beam |
| Launch front | 26 u/s, a fireball head | 30 u/s | 28 u/s, a compact vapour head |

The motion number stays near half of Fire's. Fire's flame tears over its whole area every frame, while the cold's crests are larger shapes that change more slowly. The judges read the crests' travel as motion ("you can follow a white pulse from the staff toward the goblin"), which the metric's pixel difference under-counts.

## Where I disagreed

- **Round 1 critic:** it asked for frost coverage anchored to the body's skeleton. The beam contract has no access to the body, so the frost envelope grows from the contact instead. It asked for the front to land at the sim's contact time. I did that (70 u/s), and the judges then marked the launch down for a blunt cap two thirds of the way out at 0.05 s, so round 5 put the front back to 28 u/s (Fire's is 26). The Chilled flash on the goblin at 0.05 s is the game's status look (`body-frost.ts`), outside this file; every judge marked it.
- **The advisor:** it asked to delete the rime's floor line and all along-beam particles. I kept the rime (the concept's line, narrowed) and the torn flakes at 40 %. Its thread-and-gusts structure, built as given, read as "separate shots on a thread"; the round-3 critic turned it into one continuous jet, which is where the build ended.
- **Round 4** (mine): putting a fixed narrow white thread through the crests, as the round-3 judge asked ("keeps a narrow white core visible through each flare"), made the next judge see "a straight silver filament that looks much the same across all seven hold frames". A judge asking for a constant core and the user asking for a core that isn't solid pull opposite ways; the user wins, so the core moves.

## Lessons

- **Judge variance is about a grade.** Round 1 was "ok" next to two weaker candidates, "weak" alone, then "ok" again in a later three-way. Judging candidates together, absolute but side by side, gave steadier calls than single builds; the final calls come from those.
- **A fixed bright line reads as an object** at the game camera, whatever moves round it (combo-4's hairline, round 4's thread, round 1's strip-like column). What read as energy was width and light travelling together down the middle.
- **Separate travelling blobs read as shots**, not a beam (round 2). The swell has to ride on a continuous jet.
- **Launch timing beats sync:** a visible head travelling out at Fire's speed sold the launch even though it lands a little after the sim's hit.
- The judge prompt kept saying the release strip was 1.5 to 2.5 s after I moved it to 1.1 to 1.6 s (the goblin dies at about 1 s and the beam ends at about 1.4 s). The image labels were right and the judges noticed. Fix the prompt with the strips next time.
- The Codex critic needs `-C <repo>` to read code; the first critic call ran in the evidence folder and couldn't.

## The prompts

### Judge prompt (every judgement; the image list appended)

```text
Do not generate images. Do not edit files. Answer in text only.

You are judging spell visual effects in a 3D top-down co-op wizard game (chunky toon style, pale sandstone floor). Judge on an absolute bar: would the game's art director call each one terrible, weak, ok or good? Do not compare candidates with earlier versions; judge each on its own against the reference and the notes.

THE SPELL: Arcane's beam carrying Cold: a freezing beam. The caster holds a straight beam from the staff tip to whatever it hits (here a goblin); it chills what it holds. The design rule: when Arcane's beam carries a second element, that element dominates the look ("arcane+fire is a fire beam, not an arcane beam infused with fire"); Arcane gives only the shape (a straight held line, its timing, travelling pulses). So this must read as a beam of freezing cold.

THE IMAGES (each file name says what it is):
- REFERENCE (files starting "REF-"): the Fire version of this beam, which the art director accepted ("it looks pretty good"). Use its motion as the bar for "a beam": fast, pressurised, alive.
- Candidates (files starting "A-", "B-", "C-", one or more candidates): for each, "hold14" = seven consecutive frames 1/30 s apart during the hold at the GAME CAMERA (view 14, what players see); "hold9" = the same seven frames closer (view 9); "launch" = 0 to 0.25 s every 0.05 s; "release" = 1.5 to 2.5 s every 0.2 s (the button is released at about 1.5 s). Frames read left to right, top to bottom, and are labelled with their time. Compare consecutive frames to judge motion: what moves, how far, and what stays the same.
- The concept sheet: wrong style (realistic); read for ideas only. The chosen direction is its TOP-LEFT panel: a narrow pale-cyan beam with a white core, frost forming along its edges and breaking off as glittering flakes, cold mist sinking to the floor; plus a rime line on the paving.

COLD'S CARD: white and pale cyan to deep steel blue (#ffffff to #163e7a), a dark steel line for contrast; snow powder; a ragged mist that SINKS (never rises: rising is Steam); frost; a grey-blue rime film with white veins; flakes settle.

THE ART DIRECTOR'S NOTES, verbatim:
- On an earlier Cold beam build (a thin line with ice crystals growing on it): "static ice crystals looks ridiculous on a beam. Center just looks solid instead of any sort of interesting dynamic effect"
- "Frost looks awful"
- On an earlier version: "the held beam is a solid ice sword, an object held out at the goblin, not a beam of cold".
- On the Fire beam (all elements): no flat stretched band; no strings of small sprites dressing the beam; the staff end must look good while it runs; the launch has a moment; the hit answers what was hit, spreading over the body; width near the Fire beam's (Fire's smoke after release was "10x wider than the beam", which was bad).

THE CHECKLIST (pass or fail each, for each candidate, judged on the consecutive-frame strips):
1. Reads as a beam of cold energy, not an ice object (no rod, sword or lance silhouette).
2. Nothing static on the beam: the core and its frost visibly move/change frame to frame.
3. The centre is not a solid flat band; it has internal motion and depth.
4. Reads as Cold (white, pale cyan to steel blue; frost, snow, sinking mist), never Water, never Arcane pink.
5. The hit reads: frost spreading over the target, which stays visible.
6. Width near the Fire beam's at the game camera; nothing after release wider than about twice the beam; launch and staff end look good.

THE ASK, for each candidate:
(1) At the game camera, the art director's word: terrible / weak / ok / good, with one line why.
(2) Pass or fail on each of the six checklist items, a few words each.
(3) The single biggest problem.
Then rank the candidates. Be blunt; "ok" means you'd show it to the art director as a first pass without embarrassment.
```

### Critic prompt (rounds 1 and 3), in outline

The same spell, notes, must-never list, concept and card as the judge's; a description of the build with the code paths (`beam-cold.ts`, `beam-fire.ts`, `beam-core.ts`, "you may read them"); the image list; then the latest judge's verdict verbatim, my own read and the motion numbers (round 1), and the ask. Round 1: "name up to three changes, ranked, that would most move this from 'ok' to 'good' against the Fire reference and the art director's words. Structural changes are welcome (not only values). Each as an exact code change in beam-cold.ts (what to change, to what), and what it fixes in the image. Don't score it." Round 3: "up to three changes, ranked, that would make the core itself read as cold energy rushing from staff to target at the game camera, as one sustained stream, while keeping the travelling width."

Its answers in short. Round 1: "Separate the travelling core from the vapour's opacity" (pulses at 15 u/s every 1.5 u, a thread of 0.025 u radius swelling to 0.055, central density down 40 %, deeper steel at the torn sheath); "Remove the continuous under-beam veil and sharply reduce floor mist"; "Make frost accumulate on the hit body, and synchronize contact". Round 3: "Replace candidate 3's static strip with a travelling, high-contrast volumetric core" (energy = 0.65 wave + 0.55 noise, core radius 0.30 to 0.50, a dark steel minimum, white for high energy); "Make the width wave continuous and remove the separate gust silhouette" (radius 0.72 to 1.25 R); "Anchor the flow at the staff" (star 0.12, glow 1.8).

### Advisor prompt, in outline

"You are advising on a change of APPROACH (not tweaks)": the spell, the art director's words and the Fire bar; what had been tried (the three candidates and round 1 with their verdicts verbatim, combo-3's lance and combo-4's crystals); my reading of the difficulty ("Cold's palette is white/pale cyan/steel on PALE stone, so a continuous pale-blue volume of constant width reads as a solid object (a rod) at game distance, and anything thinner disappears"); the ask: "propose ONE approach for the held shaft that will read at the game camera (where the beam is ~8 to 14 pixels wide) as a beam of freezing cold energy in motion, not a rod or cable... which layers, their order, the silhouette (how its width changes over time and along the beam, how fast, why that reads as motion), values (where darks come from on pale stone without becoming an outline), colours, speeds in u/s, alphas. Name the main risks."

Its answer, the key lines: "Make the width of the beam travel... Give Cold a straight, two-pixel thread and let each pulse carry the rest of the silhouette with it. A patch of sandstone beside the thread should disappear under a gust of frost, then become fully visible again before the next gust arrives." Layers: a frost wake per pulse (0.9 u, opening to one side, a dense blue-grey patch at alpha 0.6, pale wisps at 0.25 to 0.35), the thread (glacier blue at 0.65), a white-blue head (0.35 u, alpha 0.9); a head every 0.2 s at 12 u/s. Risks: "Identical wakes will read as a row of bolts"; "Fine noise will average back into a sleeve at view 14"; "If only the white streak moves, the shaft still has the original problem."
