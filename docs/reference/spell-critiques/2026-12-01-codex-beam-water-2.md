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

**Status: not judged.** Codex was out of quota until 4:36 AM (a test call at 1:00 AM said so); the clock wait was then stopped by the session for low memory at 2:38 AM, before the quota returned. The judge prompt is ready: `tmp/water5/j1.txt` with `j1.imgs` (A = slugs, B = sheet, C = hose, then the Fire reference and the concept); run `bash tmp/water5/ask.sh judge <abs path>/j1` from the job folder.
