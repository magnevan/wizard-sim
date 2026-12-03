# Codex on the Water beam (Arcane + Water, round combo-3), 2026-12-01

The user: "can you use codex to iterate with the agents until its presentable to me?" So the Water look of Arcane's beam (`game/packages/client/src/view3d/fx/beam-water.ts`) went through six critic rounds before the user saw it. Each round rendered the same evidence: one cast at five moments (0.05 s launch, 0.2 and 0.6 s running, 1.2 s holding the hit, 1.7 s after release), close (view 9) and at the game camera (view 14), plus the concept `docs/reference/spell-concepts/beams/beam-water-1.jpg`. The critic (Codex `gpt-6.1-terra`, text only) named three ranked code changes and never graded. A fresh judge (Codex `gpt-6.2-astra`, no history) compared the current build with round 0 as an unlabelled, shuffled A/B pair.

Round 0 was the first pass: a tube cut through the camera-facing strip (depth along the chord: pale rims, teal middle), streaks in its round coordinates, a dark rim, a splash of torn foam and drops off the hit, a launch burst, a wet line on the floor.

| Round | What the critic said, in a line | Built | Kept? |
|---|---|---|---|
| 1 | Teal should fill more of the tube with less white over it; the floor residue reads as a shadow and lingers, so make it broken, lighter and dry from the edges within 0.35 s; aim the hit splash back toward the caster with larger films; cut the steady spray at the staff | All of it, with the wet line also broken into patches | Kept |
| 2 | The launch front flares white before the water reaches the target (the shared `uHitL` is on while the beam grows): open into the splash only once `f.hitOn`; 20 % more radius with a smaller bulb and hit flare; more numerous, smaller splash films | A line-only `uWaterHit` uniform (hooked onto this look's line material from the parts), the wider rope, the splash changes | Kept. Judge 1 picked it over r0 but said "no": "the held jet still reads as a flat ribbon" |
| 3 | A connected splash of larger films; a deeper centre with a one-sided highlight; a wider, darker wet line | The splash and wet line as asked. In place of the critic's fixed-side highlight, real tube lighting: the front-surface normal rebuilt from the strip (`cameraPosition`, `uA`/`uB`), a sky light, world-fixed round coordinates for the streaks | Kept |
| 4 | A stronger top-to-underside value gradient (`nf.y`); highlights that wrap the rope at a shallow angle; fewer, smaller splash films so the contact shows | All three (the wrap crests broken by noise so they don't tick like a spiral) | Kept. Judge 2 picked it over r0, still "no": "a flat strip" |
| (5) | — (my own, on judge 2's note) | Banded shading: a deep underside, teal flanks, a pale top, one narrow highlight. At first too pale, a glassy rod: the highlight was far too broad, so I narrowed it and returned the top to teal | Kept the bands |
| 5 | Still pale at the game camera: take the view direction across the axis (the raw one leans along the beam), shade by `nf.y` from deep to teal, a narrow highlight (`pow 64`), fewer white streaks; a concentrated backward splash thrown up; a tighter launch cone and a fuller bulb at the staff | All of it; then I put the streaks (0.25 to 0.38) and the highlight (0.55 to 0.85) part way back up, as the rope had gone plain cyan | Kept (r6b). Judge 3 picked it over r0: "its darker underside gives the jet a rounded cross-section; the splash spreads back from the goblin". Still "no": "a solid aqua rod. It needs a deep teal core with a few sharp, broken white streaks" |
| (7) | — (my own, on judge 3's note) | A deep absorbing core and sharp white dashes | Not judged alone; replaced by round 6 |
| 6 | The dashes are too fine for the game camera: wider lanes round the tube cut into travelling dashes, an even deeper core; smaller, sparser splash films; a tighter bulb and a source nearer the staff | All of it (the splash only part way) | Reverted. Judge 4 picked r0 over it: "the white streaks run side by side from the staff, so the eye sees a striped ribbon" |

**Blind verdicts** (Codex `gpt-6.2-astra`, no history, shuffled):

| Pair | Better | Presentable? | Its biggest problem |
|---|---|---|---|
| A = r2, B = r0 | A (r2) | No | "the held jet still reads as a flat ribbon. A darker underside and highlights that curve around the core would give it depth" |
| A = r4, B = r0 | A (r4) | No | "the shaft still reads as a flat strip. A deeper teal underside and a narrow highlight curving around the flow" |
| A = r0, B = r6b | B (r6b) | No | "Its pale, nearly uniform surface reads as a solid aqua rod. It needs a deep teal core with a few sharp, broken white streaks" |
| A = r8, B = r0 | B (r0) | No | (of r0) "The white streaks run side by side from the staff, so the eye sees a striped ribbon" |

So the loop stopped at six critic rounds without a "yes". The final build is r6b, the last judged winner. What the judge still asks for: a rounded jet whose surface isn't uniform, with a few streaks carrying the eye to the hit. Adding the streaks back flattened it into a striped ribbon again. The two asks pull against each other at this width (about ten pixels at the game camera).

**Where I disagreed with the critic.** In round 3 I replaced its fixed-side highlight with real lighting (a fixed side flips with the beam's direction). In round 5 the rope went plain cyan, so I brought the streaks and highlight part way back. In round 6 I halved its splash cut, since the judge had praised the splash.

**Lessons.** A narrow jet seen from above shows mostly its top, so the shading has to be shaded across its width, not centred: a broad highlight turns it into a glass rod. White streaks are what make it read as moving water, and also what flatten it into a ribbon. Judges flip on that balance. The wet trail was read once as a shadow (by the art lead) and once as weight behind the shove (by the judge).
