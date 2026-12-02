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
