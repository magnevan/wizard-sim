# Codex on the Lightning beam, take 2 (Arcane + Lightning, round combo-5), 2026-12-01

Round combo-5 rebuilds the Lightning beam (`game/packages/client/src/view3d/fx/beam-lightning.ts`, recipe `arcane,arcane,lightning,lightning/force`) under the new beam protocol: three structurally different candidates first, then refinement judged by an absolute Codex judge on consecutive-frame motion strips, against the Fire beam as the accepted reference. The previous record is [2026-12-01-codex-beam-lightning.md](2026-12-01-codex-beam-lightning.md); the method follows [the Cold beam's take 2](2026-12-01-codex-beam-cold-2.md).

## Spec

**The concept panel.** The user picked idea 2 of `docs/reference/spell-concepts/beams/beam-lightning-1.jpg` ("2 looks the best"; the review page names it "the rail in a sheath of ionised haze"), the top-middle panel. Combo-3 and combo-4 had built idea 1 (the charged rail with bolts flashing round it), which is part of why the user found both "not like the concept". Panel 2, close up: a straight, thick, bright white core from the staff's tip to the goblin's chest, with a soft lavender-white glow hugging it; round it a spindle of saturated violet haze, widest mid-beam (about four times the core) and tapering to both ends, its outline wavy; inside the spindle, thin white-lavender filaments running lengthwise, splitting and rejoining, a couple tracing its edge; bright flares where the core meets the staff and the goblin. No forks flung far out, no floor bolts. (Its chain bolt to a second goblin is out of scope: the sim's beam doesn't chain.)

- **Job:** a held beam that shocks what it holds; the player sees who is zapping whom, and that the target is being electrocuted.
- **Silhouette:** a straight white rail from staff to target inside a narrow violet spindle, about the Fire beam's width at the game camera.
- **Leading element:** Lightning dominates the look; Arcane gives only the straight held line and its timing.
- **Movement:** Lightning's own: still frames that die. Nothing slides. Filaments and bolts are struck whole on jittered beats (several a second), flash and fade as afterimages; the haze's veins are struck anew on each beat; the core's brightness steps.
- **Colour:** white cores (#ffffff) in a pale lavender glow (#c7a8ff), the charged air a deeper blue-violet (towards #4a2aa0). Never Arcane's magenta or pink.
- **Timing:** the launch is a stepped leader reaching out over the beam's 0.1 s grow, then a return stroke (the brightest, widest bolt) at contact; sustain while held; on release the last bolts die as afterimages within about 0.3 s and the haze thins away.
- **Layers:** (1) the white rail, (2) the violet spindle and its veins, (3) the filaments and a fork or two; at the hit, arcs crawling over the body and down to the floor in a small pocket of charged air.
- **Not:** a flat lavender stripe; a wide tangle of equally bright zigzags; Arcane's pink beam; a rope that wiggles (moving bolts).

**Why the rejected builds failed.** Combo-4's r7 (busy: many equally bright filaments round the core) read as "a wide zigzag lattice"; r11 (calm: a steady core and a few dim filaments) read as "a flat lavender stripe". Both followed panel 1, not panel 2; both used covering bolts with dark rims, not the additive white-and-lavender of the approved Arc; and both were judged on stills.

**Must never:** a flat stripe; a wide tangle of equally bright zigzags; anything that ignores the concept panel.

**Checklist for the judge** (pass/fail each, on the consecutive-frame strips):
1. Looks like the chosen concept panel (idea 2) at the game camera.
2. A traceable bright line from hands to target, with a few distinct forks: not a flat stripe, not a tangle.
3. Electric motion: bolts re-strike as still frames that flash and die (no smooth sliding), visibly changing frame to frame.
4. Reads as Lightning (white cores, lavender glow), not Arcane pink.
5. The hit reads: arcs crawl over the target, which stays visible.
6. Width near the Fire beam's at the game camera; nothing after release wider than about twice the beam; launch and staff end look good.

## No Codex this round

**Every verdict below is my own read; no Codex judge or critic saw this beam.** Codex was out of quota until 4:36 AM (a test call at about 1 AM: "You've hit your usage limit... try again at 4:36 AM"). The background wait for the quota was stopped by Claude Code at 2:38 AM because the machine was critically low on memory, and it must not be restarted unattended. So the build stops after phase 1 and my own refinement, with the judge's evidence folder ready (below) for a judgement when the quota and the machine allow.

## What all three share

Everything is drawn by the look's own parts (Arcane's line returns nothing). The bolts are Lightning's own (`lightning.ts`: the Arc's `channel()` kinks, its white core in a blue-violet glow), drawn covering a little (the glow darkens the pale stone by up to half) rather than purely added, so they don't wash to white on sandstone; the ionised haze along a path is the Arc's approved "tex 3" veins over a covering blue-violet. Shared moments:
- **Launch:** a stepped leader reaching out along a fixed jagged path as the beam grows (0.1 s, with two feelers at its tip), then the return stroke at contact: the brightest, widest bolt with three forks, full for 0.07 s and fading over 0.3 s, a flash at the staff and on the body.
- **Staff:** a small white point and two short arcs re-struck about 9 a second.
- **Hit:** 4 + runes (up to 8) arc slots crawling over the goblin's body (centred 0.47 u past the beam's end), every third running to the floor, each re-struck about 6 a second and fading as an afterimage; a faint pocket of charged air on the body.
- **Release:** nothing new fires after the button goes up; the last bolts die as afterimages within about 0.3 s, the haze thins away within about 0.8 s, no wider than the beam.

## Phase 1: three structures

Switched by a knob during phase 1 (`3d.beam.lightning.cand`):
- **The arc on the line** (`arc()`): the approved Arc's bolt from the staff to the target, one at a time (the newest replaces the last, about 6.5 a second, jittered), kinks up to about 0.3 u off the line, one to three forks of 0.4 to 0.9 u off each bolt, veined haze along each path for 0.6 s. No straight line at all.
- **Channel and strikes** (deleted): a thin straight white channel with a narrow lavender glow, its brightness stepping in stretches 14 times a second; three slots of discrete bolts (5 and 3.5 a second) striking along 0.6 to 2.8 u stretches of it, each its own shape, a fork on half, fading over 0.4 s.
- **The sheath** (`sheath()` and the `CORE` strip): panel 2 as drawn. A straight white rail (half-width about 0.05 u) in a narrow lavender glow, its brightness stepping in stretches 14 times a second; round it a spindle of covering blue-violet haze, widest mid-beam (about 0.24 u half-width at four runes) and tapering to both ends, its outline and its veins struck anew 12 times a second; four filaments running most of the length inside it at their own offsets (one landing on the goblin), each re-struck about 7 a second; two forks leaving it (5 a second, 0.6 to 1 u, with a twig).

Evidence: `game/shots/fx/cb5l-p1c{0,1,2}-{hold14,hold9,launch,release}.png` (c0 the arc, c1 the strikes, c2 the sheath) and packs `cb5l-p1c{0,1,2}-pack/`; the Fire reference is `cb5c-REF-*` (from the Cold round). The judge's folder, shuffled and with the concept and the prompt head, is the job's `tmp/lt5/j1/` (A = strikes, B = sheath, C = arc; prompt `tmp/lt5/judge-head.txt`, run with `tmp/judge.sh`). All strips use `undying=1`: with Lightning's damage the goblin died at about 0.65 s, so the 0.6 to 0.8 s hold window showed a beam with nothing to hit.

**My read** (no judge), at the game camera:

| Candidate | Word | Why | Biggest problem |
|---|---|---|---|
| the sheath | ok | The only one that looks like panel 2: a white rail in a violet spindle with veins and filaments flickering in it, the stone dark under it, about Fire's width | Paler than the concept's saturated violet; at view 14 the veins average to a lilac wash, so it sits close to "a lavender stripe" in a still; the motion (veins and filaments re-struck every frame or two) is what separates it |
| the arc | weak to ok | Reads as Lightning's approved Arc, a single jagged bolt re-struck several times a second with a few forks; electric, nothing slides | Not the concept: no straight rail, no sheath; at view 14 the bolt is a thin pale zigzag |
| channel and strikes | weak | A thin straight line with short bolts appearing along it | Too thin and faint at the game camera; the strikes read as specks; nearest to "a flat lavender stripe" when no strike is up |

| Checklist (my read) | the sheath | the arc | strikes |
|---|---|---|---|
| 1. Like panel 2 | Pass (paler) | Fail | Fail |
| 2. Traceable line, few distinct forks | Pass for the line; forks pass at view 9, faint at view 14 | Pass | Line pass, forks fail |
| 3. Still frames that flash and die | Pass | Pass | Pass |
| 4. Lightning, not Arcane pink | Pass (blue-violet; first builds were pinkish, fixed) | Pass | Pass |
| 5. Hit: arcs over a visible goblin | Pass | Pass | Pass |
| 6. Width, release, launch, staff | Pass | Pass | Pass |

**Winner: the sheath. Runner-up: the arc**, kept behind the knob `3d.beam.lightning.arc` = 1 (default 0). The strikes are deleted.

## Phase 2: my own refinement (no critic)

| Round | What I saw | Built | Kept? |
|---|---|---|---|
| p1 fixes (before the phase-1 renders were final) | Additive white and lavender washed to near-white on sandstone (all three looked like the same pale smear); the veins lit most of the sheath | Bolts and haze made covering (glow alpha 0.5, haze alpha 0.6, sheath 0.8 to 0.9); veins sharpened (ridge × 18, squared); the sheath bluer | Kept |
| r1 | The spindle looked fat at the staff and thin at the goblin; the rail's glow as wide as the sheath near the ends (a debug render showed the spindle itself symmetric) | The rail's glow narrowed (1.9 × the core, alpha 0.6); the outline's wobble smaller and finer (0.85 to 1.15, 2.2 a unit); the rail a little wider; the sheath deeper | Kept |
| r2 | The veins still whitened the violet | Vein strength 0.85 → 0.6, base violet (0.10, 0.04, 0.55) | Kept (final) |

## Final build and numbers

The final is the sheath (r2), `3d.beam.lightning.arc` = 0. Evidence: `game/shots/fx/cb5-lightning-final-pack/`, `game/shots/fx/cb5-lightning-final.mp4` (with `-clip.png`), strips `game/shots/fx/cb5l-r2-{hold14,hold9,launch,release}.png`.

| | Fire (reference) | Final (the sheath) |
|---|---|---|
| Visible features along the beam | gas 16.5 u/s, pulses 14.9 u/s | nothing travels (Lightning's card): veins and outline re-struck 12 a second, the rail's stretches 14 a second, four filaments about 7 a second each, two forks 5 a second, hit arcs about 6 a second per slot |
| On the hold strip at view 14 | a bead moves about a third of the spacing a frame | the veins change on most frames; a new filament or fork appears every frame or two |
| Width at the game camera (640 px frame, view 14) | about 15 to 20 px | about 12 to 16 px mid-beam, tapering to a few px at the staff and the goblin |
| Motion in the middle (`--metrics`, game view) | 0.434 | 0.28 (inner 0.284); phase 1: arc 0.263, strikes 0.213, sheath 0.253 |
| Contrast | -0.014 | 0.046 |
| After release | | the haze thins away within about 0.8 s, inside the beam's width |
| Launch | 26 u/s fireball head | a stepped leader over 0.1 s, then the return stroke |

## Where I disagreed (with the brief, there being no Codex)

- The brief's checklist asks for "a few distinct forks"; panel 2 has almost none (its filaments stay inside the sheath). I kept two short forks leaving the sheath; at the game camera they are faint, which I'd accept over making the beam busy again.
- The approved Arc is purely additive; on the beam I made the bolts and haze partly covering. Additive white and lavender on the sandstone washed every candidate to the same pale smear.

## Lessons

- With Lightning's damage the goblin dies at about 0.65 s; use `--q "undying=1"` for every Lightning beam strip, or the hold window shows a beam hitting nothing.
- A debug colour band (`step(0.5, s)` in the shader) settled in one render what three guesses about "the spindle is lopsided" didn't: the shape was fine, a too-wide glow on top of it made it read lopsided.
- Additive Lightning reads on a dark or busy ground; on pale sandstone it needs some cover to keep its violet.

## The prompts

None were sent this round (see "No Codex this round"). The judge's prompt head is in the job's `tmp/lt5/judge-head.txt` (the Cold round's absolute-judge prompt with Lightning's spell, panel 2, the card, the user's words and this checklist), and the critic's in `tmp/lt5/critic-head.txt`.
