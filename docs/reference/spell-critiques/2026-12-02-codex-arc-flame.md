# Codex on the Flame arc, rounds combo-13 and combo-14 (2026-12-02)

Recipe `lightning,fire/force` (and `lightning,lightning,fire,fire/force` for four runes); file `game/packages/client/src/view3d/fx/arc-flame.ts`. The protocol as in [the Steam beam's record](2026-12-01-codex-beam-steam-2.md): an absolute judge on consecutive-frame strips each round, critics' changes weighed against the spec. Midway the coordinator restructured the round (after a machine restart): three structures behind a mode knob, judged blind, then polish rounds on the winner.

## The user's words

- On round combo-12's first draft (`cb12-flame-*.mp4`): "Conceptually the direction feels good, definitely needs a lot of polish."
- Earlier, on effects that read right: "careful not to change too much".
- During this round, on the round-4 strips (view 14, four runes) and the mode-2 test at view 9: "Fire looks a bit strange, but maybe I have to judge it in motion."

## The spec

- **Job:** Lightning's held arc carrying Fire. Lightning gives the path, the beat (about 4 bolts a second, each held 0.14 s) and the chain; Fire gives the look (the second element dominates).
- **Silhouette:** a jagged bolt made of flame on Lightning's own path (`channel()`, same seed), forks toward the body, flame gathered at the corners.
- **Movement:** still between strikes, like lightning; the life is in the re-strike, the flame boiling in place and the embers falling. Never a flowing jet.
- **Colour:** Fire's ramp, white-yellow to orange to deep red, near-black soot. No violet of its own.
- **Timing:** the strike holds 0.14 s, burns out in about 0.1 s, leaves a red afterimage for about half a second; floor cracks cool over 2 s; embers and smoke for a second or two.
- **Layers:** the bolt's flame, a white-yellow core, a burst on the body and a flare at the staff, the afterimage, embers, floor forks and their cracks, smoke threads.
- **Not:** a flame jet, a yellow-white electric line, washed-out orange on sand, a pale halo round cracks, repeated dark dots.

**The checklist** (the judge scores each):

1. Reads as Fire first at the game camera (view 14).
2. Presence comparable to the pure Lightning arc (reference L) at the game camera.
3. Strikes and re-strikes like lightning: still shapes replaced on new paths, not flowing.
4. Contrast on the pale sand.
5. The dim red afterimage and ember-lit floor cracks; no pale halo round the cracks.
6. Embers that read as falling sparks; now and then a smoke thread.
7. No violet of its own; no repeated dark dots or pits.

References: L = `lightning,lightning/force` (approved), F = `arcane,fire/force` (the Fire beam, approved, for the flame material only), the concept `docs/reference/spell-concepts/arcs/arc-flame-1.jpg` (panel 2 with 4 to 6).

## Part 1: polishing the first draft's structure (the gas sheath)

| Round | Built | Judge |
|---|---|---|
| 0 (the cb12 draft) | none | **ok**; passes 3, 4, 7; fails 1, 2, 5, 6 |
| 1 | the sheath wider (`rf` base 0.2 to 0.3), an opaque soot-dark outer band for contrast, a thicker core (0.022 to 0.034), fat tongues at 2 or 3 kinks (new knob `flare`), the crack's pale halo removed, the afterimage longer (0.2 to 0.4 s) with a soot band, bigger embers with deep red rims, the smoke wider, leaning, more often | **ok**; passes 3, 4, 5 (narrowly), 7; fails 1, 2, 6 |
| 2 | the judge's ask: a hollow flame (bright lip, see-through patchy interior, soot only as broken accents) | **weak**; fails 1, 2, 4, 5, 6 |
| 3 | round 1's dense gas back, the soot band broken by noise, boiling darker patches, the sheath 20 % wider | **ok**; passes 1, 3, 4, 7; fails 2, 5 (narrowly), 6 |
| 4 | tongues shaded with an asymmetric hot lip, a deeper pocket and soot only at the tip; the afterimage ember red from its first frame; embers 0.15 u, longer streaks; smoke threads wider and darker | not judged on its own (it became mode 1 of part 2) |

Judge verdicts, verbatim:

- Round 0: "**ok.** At view 14, the strike has a clear forked silhouette and snaps into place convincingly. The span from staff to goblin still looks like an orange bolt with flame along its edges." Biggest problem: "The bright wire is the only shape that reads continuously at game scale. The flame lobes are too small to give the bolt its material identity."
- Round 1: "**ok.** At view 14 the strike catches the eye and the fork is easy to follow, but the dark outline and solid yellow-orange middle make it look like a hot, serrated strip." Biggest problem: "The flame's brightest part runs down the middle, while soot traces almost the whole outer contour. That makes every little tooth legible, but gives the flame a solid surface."
- Round 2: "**Weak.** At view 14 the strike has a clear lightning silhouette, but the staff-to-goblin span reads as a cream-coloured bolt." 4 fails: "the peach sheath merges with the paving." My read agreed: the see-through interior washed out on the sand. Reverted.
- Round 3: "**ok** — At view 14 the live strike reads as a jagged bolt of fire, but its strongest frame looks like a solid, serrated strip, and its quieter frames almost disappear into the sand." Biggest problem: "The main span gets its presence from a bright spine with a nearly continuous dark outline ... F's most convincing fire has bright lips curling around darker pockets."

The same problem (a solid surface, not flame) three times running licensed a change of structure for the bolt's flame. The coordinator then asked for part 2.

## Part 2: three structures, judged blind

Behind `3d.arc.flame.mode` (everything else shared: path, beat, afterimage, embers, cracks, smoke):

1. **Gas sheath:** round 4 above.
2. **Tongue chain:** a lean spine, the flame being two procedural tongues to a run, licking forward to alternate sides.
3. **Painted licks:** a lean spine, the flame being Fire's own painted licks (`content/generated/fx/fire-licks.png`, the sheet the spray and floor fire use) laid along each run, with a big one standing out from two or three corners; a broken soot rim round each lick (the lick drawn a little larger, darkened).

A first render of part 2 was void: my jobs script split `name=recipe|knob=value` on every `=`, so all three ran with the knob unset (mode 1). Caught on the sheet's label and re-rendered.

**The judge** (fresh, A = 3, B = 1, C = 2, told not to read code), verbatim:

> **A — Good.** At view 14, the red rim and pointed flame tongues make the live strike easy to pick out against the sand. The fork still reads as lightning. (Fails 2, 5, 6.) Biggest problem: "The main span has the same thick, rounded red outline across several bends. At view 9 it starts to look like a glowing cord."
>
> **B — OK.** At view 14, the strike has a hot center and a ragged flame silhouette, but the broad pale folds lose definition against the floor. (Fails 2, 5, 6.) Biggest problem: "The largest flare looks like a folded sheet with a dark cap."
>
> **C — Weak.** At view 14, the bright pieces register as a burst, but it takes a second look to trace the flame bolt from staff to goblin. (Fails 1, 2, 4, 5, 6.) Biggest problem: "The overlapping curls obscure the bolt's spine."
>
> **Ranking: A, B, C.** Give A a little of B's irregular edge at one or two major bends, where it could break up the cord silhouette while preserving the readable fork. I'd take nothing from C.

**Winner: 3, painted licks** (now the default). Clips of the three as judged: `tools/spell-fx-review/vid/cb13-flame-mode{1,2,3}-14.mp4` (part 2's code; the final mode 3 is `cb13-flame-even-14.mp4`).

## Part 3: polishing the painted licks

| Round | What the critic (the judge's own changes) said, in a line | Built | Judge |
|---|---|---|---|
| p1 | Break the cord at a bend or two; make the floor fork read as heat; make embers and smoke readable | the burn-out as the licks themselves shrinking and reddening (0.14 s) instead of the sheath; lick widths varied; corner licks bigger; floor forks orange-red, not pale; cracks wider; embers 0.2 u for the first three | **ok**; passes 1, 3, 4, 7; fails 2, 5, 6 |
| p2 | "Give the live bolt fewer, sharper bends ... taper each corner into a narrow hot diagonal"; a thin orange-red fissure at the fork tip; embers clear of the goblins | licks narrower along the runs, the spine wider (R × 0.5) with a fuller core; the floor fork without a core; fewer embers from the hit (0.4 to 0.2); the afterimage wider and the smoke wider and denser | **ok**; passes 1, 3, 4; fails 2, 5, 6 (and 7 for the Lightning runes' own Shock arcs on the goblins, which this file doesn't draw) |
| p3 | "Give two or three bends on each strike a wider, tapered flame tongue" | the corner licks longer (0.95 to 1.45 u) and wider; forks to the body given licks; the cracks' glow red-hot (not a pale hairline); the afterimage's hit disc without its dark band (it read as a blot); embers also thrown off the floor-fork tip | **ok**; passes 1, 3, 4, 7; fails 2, 5, 6 |
| p4 | "Give each fresh strike a few decisive corners with straight runs between them" | each run's lick covers only its first 45 % (the rest is the spine's straight run), spine R × 0.68; the burn-out shorter (0.09 s), the afterimage stronger at once; the mid-air smoke thread removed and every thread thin at its root | **ok**; passes 1, 3, 4, 7; fails 2, 5, 6 |
| p5 | "Carry more flame through the long diagonals" | runs' licks to 62 to 82 % of the run, spine R × 0.8, the burn-out redder, the two biggest embers 0.26 u | **ok**; passes 1, 3, 4, 7; fails 2, 5, 6 (**final**) |

Judge verdicts, verbatim:

- p1: "**ok.** At view 14 the strike reads as fire as soon as it lands, but its rounded, red-outlined lobes give it less force than the approved Lightning arc." Biggest problem: "The main span looks like a scalloped ribbon."
- p2: "**ok.** At full strength the hooked orange flames read as Fire on a lightning strike. The main span still has less presence than L, and the floor impacts are hard to read." Biggest problem: "the brightest part of the strike looks like a narrow, evenly rounded cord."
- p3: "**ok** — At view 14 the live strike reads immediately as fire, but its rounded, red-outlined curls give it the silhouette of a burning ribbon. The lightning beat reads more clearly than the lightning shape." Biggest problem: "The main span itself curls ... In the concept, the eye can trace sharp changes of direction *through* the flame."
- p4: "**ok.** At view 14 the strike reads immediately as fire, but the two tall flame tongues catch the eye more strongly than the jagged bolt connecting staff to goblin." Biggest problem: "Between those peaks, the narrow, wiry stroke makes the effect look like a bolt with flames attached."
- p5: "**OK.** At view 14 the live strike reads immediately as fire, but the two tall, red-outlined curls draw the eye away from the jagged staff-to-goblin path." Biggest problem: "The concept's strongest feature is that the *zigzag itself* appears to burn."

**Stopped** after p5: five polish rounds at "ok", the same three items failing, and the judge swinging between "a ribbon of curls along the runs" (p1 to p3) and "isolated curls on a thin wire" (p4, p5). p5 is the middle of that swing and my pick.

## Measured numbers (view 14, `--metrics` over 0.3 to 1.2 s)

| Build | Coverage mean (min, peak) | Motion (inner) | Contrast (signed) |
|---|---|---|---|
| REFERENCE L, Lightning arc | 8.57 % (6.06, 10.54) | 0.12 (0.095) | +0.101 |
| REFERENCE F, Fire beam | 4.57 % (4.26, 5.00) | 0.405 (0.407) | 0 |
| r0 (cb12 draft) | 5.16 % (1.83, 7.83) | 0.427 (0.409) | +0.052 |
| r1 | 5.56 % (2.08, 8.11) | 0.466 (0.456) | +0.019 |
| r2 | 5.67 % (2.33, 8.11) | 0.395 (0.388) | +0.055 |
| r3 | 5.77 % (2.33, 8.26) | 0.449 (0.446) | +0.017 |
| r4 = mode 1 | 5.84 % (2.43, 8.37) | 0.448 (0.446) | +0.013 |
| mode 2 | 5.84 % (2.45, 8.50) | 0.426 (0.420) | +0.022 |
| mode 3 (part 2) | 5.71 % (2.45, 8.27) | 0.422 (0.417) | +0.015 |
| p1 | 5.82 % (2.39, 8.34) | 0.421 (0.414) | +0.018 |
| p2 | 5.86 % (2.61, 8.25) | 0.400 (0.392) | +0.012 |
| p3 | 6.02 % (2.61, 8.40) | 0.414 (0.407) | +0.006 |
| p4 | 5.95 % (2.60, 8.25) | 0.383 (0.373) | +0.016 |
| p5 (final) | 6.01 % (2.60, 8.36) | 0.396 (0.388) | +0.010 |
| p5, four runes | 7.02 % (2.96, 10.56) | 0.424 (0.420) | +0.009 |

What the numbers can and can't say: coverage counts the goblins' Burning flames (the minimum, about 2.5 %, is mostly them, between strikes), so it moves little. L's minimum of 6 % is its ionised-air haze holding the path between strikes; the Flame arc has no counterpart, which is checklist item 2's failure in numbers. Contrast is signed (the changed pixels' mean luminance minus the floor's), so the deep red rims and the hot core cancel; its fall from r0 is the dark rims arriving, not lost contrast. Motion is above L's because the flame boils and the goblins burn; the judges never called the bolt flowing (item 3 passed every round).

## What reads as "strange" (the user's note)

My read of the stills the user saw (round 4 at four runes, and the mode-2 test): (1) between strikes the bolt dropped to a thin brown thread: the afterimage's soot band darkened the sand to brown; (2) at the strike the sheath was a ragged band of torn, soot-edged chunks rather than a bolt of flame, and mode 2's tongues read as loose flakes; (3) in the hold strips the bolt is all or nothing, a few frames of a full strike then a near-empty gap, which stills make look like flicker. The coordinator's guess matched (1) and (2). What changed for each: the afterimage band is now deep red, not brown, and its hit disc has no band (it read as a blot); the bolt's flame is now painted licks off the corners with straight runs between; (3) is Lightning's own beat and is meant to be judged in motion, which is why the clips matter more than the strips here.

## Where I disagreed or held back

- Round 2's hollow interior was the judge's first-ranked change; it lost the contrast item and the verdict fell to weak. Reverted after one round. Lesson for flame on pale sand at this camera: the interior must stay dense; the hollowness has to come from shape (licks), not from transparency.
- The afterimage: p2's judge wanted it shorter (toward 0.15 s); every other round wanted the path readable in the gap. I kept 0.4 s and made it redder instead.
- The judges never read a smoke thread at view 14. I removed the mid-air thread (from above it was a dark blot where it began) and thinned every thread's root, but didn't push them further: the user hasn't asked for smoke, and the concept's panel 6 has one faint wisp.
- Item 7 failed once for violet arcs on the goblins; they are the Lightning runes' Shock status, drawn in `lightning.ts`, not by this file. Later prompts said so.

## Open

- **Presence between strikes** (item 2, every round): Lightning's held arc holds its path between strikes with a haze of ionised air; the Flame arc has only its afterimage. A Fire counterpart (a low band of heat shimmer or thin smoke along the path for about a second) would be a new layer, so I left it for the user.
- **Embers and smoke at view 14** (item 6, every round): readable at view 9, not at 14.
- **The floor fork's tip** (item 5): judges still see a pale glint where the fork meets the paving.

## The prompts

In the job folder `tmp/flame-loop/`: `judge-head.txt` (the spec, the cards, the checklist, how to read the strips), `mkjudge.sh` (one candidate, with its own ranked changes as the critic), `mkjudge3.sh` (part 2's blind three-way, told not to read code), `jobs.mjs` (the evidence: hold strips at view 14 and 9, eight frames 1/30 s apart from 0.6 s; launch; release 1.2 to 2.6 s; four runes at view 14), `met.cjs` (the numbers), `ed-*.json` (each round's edits for `scripts/edit-replace.mjs`). Round combo-14 adds `judge-head2.txt` (the new spec and checklist) and `mkjudge3g.sh` (one candidate or a blind side-by-side, with the golden reference first).

# Round combo-14: molten golden lightning (a rebuild)

## The user's words on combo-13

"With fire, I have the same critisism that it only has the single bolt which is not as visually interesting. The flame licks also look really bad. Visually it just feels off for this application, just weird single flames appearing in mid air. I'm expecting something more like this vibe [https://thumbs.dreamstime.com/z/golden-lightning-strikes-fiery-landscape-digital-rendering-depicts-dramatic-scene-striking-resembling-molten-ocean-364334846.jpg] as an accent you could imagine it spraying off something resembling molten metal or thinking about something like the sparks that fly off when you're grinding metal with a blade."

The reference: golden-white lightning branching into many fine filaments inside a glowing amber haze, over molten glowing ground. The judges saw a local copy; it is a watermarked stock image and is not kept in the repo.

"The single bolt" was the hook's fault: carried looks got only the main channel. Since this round, `ArcHop.strands()` in `lightning.ts` hands over every line Lightning draws (main, splits, parallel twins, forks, tendrils).

## The spec and checklist

- **The bolt:** Lightning's whole strand set in molten gold, following each strand's width and brightness. White-hot cores, golden glow going amber and orange at the edges. Struck and re-struck on Lightning's beat.
- **Presence between strikes:** a warm amber haze of heated air along the path, veined like Lightning's violet ionised air.
- **The accent:** grinding-metal sparks off the hit, the fork tips and some kinks. Fast, short, stretched by speed, arcing down, some bouncing once, cooling to orange and red. Optionally molten droplets. Never repeated dark dots.
- **Floor:** a molten glow where strikes land, cooling. The red-hot cracks stay.
- **Removed:** every flame shape in mid-air (the licks, the tongue chain, the gas sheath). No violet of its own. Everything stays a pure function of seed and age; a spark's flight is a closed form from its birth.

The checklist:

1. Reads as molten golden lightning with sparks, not as flames.
2. Has Lightning's parallel strands, splits and forks, with the main channel leading.
3. Presence comparable to the Lightning arc (L), including between strikes.
4. Strikes and re-strikes like lightning.
5. Grinding-metal sparks you can follow.
6. Contrast on the pale sand: gold, amber and white-hot, not pale yellow.
7. Floor and residue: a molten glow where strikes land; no violet; no dark dots.

## The judge changed

Codex hit its usage limit at the first judge of this round (until 00:49), so each round's judge was a fresh Claude subagent instead. Each judge was given the brief, the images and the golden reference, and was told not to read code. These judges were harsher than Codex had been, and less steady from run to run. That is why the end of the round has a blind A/B between two builds rather than a single verdict.

## Phase 1: three structures, judged blind

The body of `arc-flame.ts` was rebuilt, and the old knobs went with it. Behind `3d.arc.flame.mode`:

1. **Golden strands:** every strand a white-hot core in a wide golden glow, the amber haze, and spark showers off the hit, the fork tips and some kinks.
2. **Molten ropes:** thicker, oranger strands that sag as they cool and drip glowing droplets, which splat on the floor as small cooling spots. Sparks only at the hit.
3. **Filament bundles (my own):** each strand a bundle of hair-fine filaments in a denser haze, over a molten pool under the hit that throws the sparks. This was meant to be the reference's "many fine filaments".

Before the judge, two fixes:

- The first renders washed to near white on the sand. Added light alone turns gold into pale yellow there, so the glow now mostly replaces the sand (alpha) with saturated gold.
- Each piece's start cap laid its glow over the previous piece's core, cutting the cores into dashes. A piece's start now reaches back only a wedge.

The judge (A = mode 2, B = mode 3, C = mode 1): all three weak. "At the game camera (view 14) the arc is a pale butter-yellow fuzzy ribbon on pale sand." The ranking was **C > A > B**:

- C was "the closest of the three to ok", with "the crispest white main channel ... and the most visible straight spark streaks".
- A and C were "near twins at view 14".
- B's "wavy, curly yellow lines" read "like frizzy plasma or noodles, not forked lightning".

**Winner: mode 1** (now the default). Clips as judged: `tools/spell-fx-review/vid/cb14-flame-mode{1,2,3}-14.mp4`. These are phase 1's code, at view 14.

## Polish rounds on mode 1

| Round | Built | Judge |
|---|---|---|
| g1 | Deeper ramp: white core, deep gold, amber, then burnt orange outward. The haze became a deep amber tint. Bigger floor glow. Sparks wider, with longer streaks, cooling faster. Darker crack seams lightened (they read as dirt). | **ok**; passes 1–4; fails 5, 6, 7 |
| g2 | The judge's ask: haze mostly added light, narrower. Edges orange-red, never brown. Sparks fewer and longer, thrown up first, the tail cooling to red. Lesser strands fade first. A molten splash under every hit. | **weak**; fails 3, 5, 6 |
| g3 | A dense deep-amber haze band again. Half the sparks thrown back toward the caster, clear of the goblins' Burning flames. Floor glow deeper orange. | **weak**; fails 1, 3, 5, 6 |
| g4 | Gold only hugs the core. Lesser strands gone almost at once after the strike (k⁴), so the main channel leads. Sparks off one or two kinks only. Smaller, hotter splash. | **weak**; fails 1, 5, 6, 7 |
| A/B, blind | g4 (A) against g1 (B) | **B (g1) ok, A (g4) weak.** "B, then A." B should take "A's hierarchy: a clean, smooth glow hugging the main channel so the lead bolt dominates". |
| **final** | g1 plus A's hierarchy (the lesser strands' fast fade) | not judged again: no rounds left |

Judge verdicts, verbatim:

- g1: "**ok.** When a strike lands ... it reads as golden lightning: a white-hot channel with kinks, plus a fork running down to the floor. Between strikes, at the game camera, it reads as a fuzzy ochre rope smeared across sand of nearly the same colour, and the grinding sparks don't show at all."
- g2: "**weak.** ... a pale yellow, frizzy band on pale yellow sand." Biggest problem: "value and hue ... the darker, saturated amber layer is missing."
- g3: "**weak.** ... a pale yellow, fuzzy band smeared over sand of the same colour." Biggest problem: "Everything except the white core is pale gold on pale gold sand."
- g4: "**weak.** ... a thin pale-yellow wire inside an orange-tan smear." Biggest problem: "the effect is the same colour and lightness as the floor."
- The A/B on g1: "**Ok.** The haze is a crackling amber band full of fine filaments, the closest of the two to the golden reference. It holds its presence on the sand, but it's busy."

## Measured numbers (view 14, over 0.3 to 1.2 s)

| Build | Coverage mean (min, peak) | Motion | Contrast (signed) |
|---|---|---|---|
| REFERENCE L, Lightning arc | 8.57 % (6.06, 10.54) | 0.12 | +0.101 |
| combo-13 final (painted licks) | 6.01 % (2.60, 8.36) | 0.396 | +0.010 |
| phase 1, mode 1 | 8.23 % (4.60, 10.89) | 0.294 | +0.059 |
| phase 1, mode 2 | 7.94 % (4.36, 10.45) | 0.300 | +0.060 |
| phase 1, mode 3 | 8.87 % (5.90, 10.93) | 0.222 | +0.048 |
| g1 | 8.81 % (5.34, 11.42) | 0.335 | +0.010 |
| g2 | 8.29 % (4.41, 11.46) | 0.340 | +0.040 |
| g3 | 8.68 % (5.19, 11.38) | 0.326 | +0.037 |
| g4 | 8.77 % (5.29, 11.43) | 0.326 | +0.013 |
| final | 8.77 % (5.26, 11.42) | 0.339 | +0.011 |
| final, four runes | 10.11 % (6.17, 13.54) | 0.346 | +0.010 |

- **Coverage:** the rebuild reaches L's coverage, and its minimum (the gap between strikes) rose from 2.6 % to about 5.3 %, against L's 6.1 %.
- **Motion:** above L's because the haze's veins drift and the goblins burn.

## Where I disagreed or held back

- **g2's additive haze.** The judge asked for a haze that glows by added light. Added light on this sand is exactly what washes to pale yellow, and g2's verdict fell. g3 and g4 went back to a tinting band, but deeper than g1's. They didn't win either, so the final keeps g1's haze.
- **The pale-yellow verdict.** All four judges said "pale yellow on sand". The renders I see read amber to burnt orange at view 14, and pale only where the white cores and their bloom sit. The judges may be weighting the strike frames. I didn't chase it further than g4: the next step would be darkening the sand under the path, a heat stain. That is a new layer, so it is the user's call.
- **The final build was not judged as a whole.** It is the A/B's winner plus the one change the A/B asked for (the lesser strands' fast fade), checked by eye at both cameras.

## Open

- **Sparks** (item 5, every round). The judges see straight orange needles round the hit, not arcs. At 3 s clip speed they do arc and bounce, but in 1/30 s strips a 0.13 s streak looks straight. Next would be fewer, longer-lived sparks thrown higher, so the curve shows within a streak.
- **Value against the sand** (item 6). Options:
  - a heat stain darkening the sand under the path;
  - a fatter white core on every strike, not just the first frames.
- **Floor glow** (item 7). It reads as pale bloom where the fork tip lands. The molten splash under every hit (g2 to g4) was dropped with them; it could come back on its own.
