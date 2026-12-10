# The campaign opening (the morning everything breaks)

Status: active · Last touched: 2026-12-10
Where each stop stands: the board at the top of the [Opening Segment](https://claude.ai/artifact/22rU6WpjmMRHrToc5YbiPi) page. The working rules: [staying on track](../campaign/README.md#staying-on-track).
Record: [brief and route](../campaign/01-opening/brief.md) · [element order](../explorations/2026-11-16-element-order.md) · [encounters](../explorations/2026-11-16-opening-encounters.md) · [battery playtest todo](../explorations/2026-11-10-battery-playtest-todo.md) · [Opening Segment review](https://claude.ai/artifact/22rU6WpjmMRHrToc5YbiPi) (beats 1 to 7, source `tools/segments/01-opening/`) · [The Morning Everything Breaks](https://claude.ai/artifact/9DwUCZHa8ibckf2vWiFews) (the route, source `tools/element-order/`) · [canon](../campaign/canon.md) · [stylised 3D](../explorations/2026-11-23-stylised-3d.md) · [flexible building](../explorations/2026-11-23-flexible-building.md)

## Where it stands

The opening is now a chain of eight stops: at each one you fix a machine and get its element, Life first ([route](../campaign/01-opening/brief.md#the-route)). Two places are built and merged to main: the drill yard (`#yard`, key 7, beats 2 and 3) and the battery (`#battery`, key 6, beats 4 to 7, `BSTEP` in `sim/src/battery.ts`, prompts in `client/src/battery-text.ts`). The other six stops are designed on paper, with Codex concept images, and not built. The battery is still written as your first cast; with Life first it's your second.

**The art direction is stylised 3D** (2026-11-23): Meshy models from Codex pictures, at Magicka's camera; code-drawn art is rejected ([decisions](../decisions/log.md#2026-11-23-stylised-3d-render-for-the-opening-pixel-and-painted-rejected-explorations2026-11-23-stylised-3dmd)). Places are built from a modular kit on a square grid (`tools/kit/`): the layout is written, code places the made pieces and refuses broken joins. The plan-made levels (court, yard, infirmary) and the pipeline compiler (steps 0 to 4) are on main; the 3D spike that drew the court is archived on tag `archive/kit-test-2026-11-23`.

## Next

- [ ] **The user's answers on building by tier** ([building the first world](../explorations/2026-12-10-building-the-first-world.md#questions-for-the-user), 2026-12-10): a review of the two 3D maps and the gaps between them, proposing a slice (courtyard, yard, infirmary, battery, walks A and B) taken up one tier at a time, with the district redrawn as a seam contract first. Five questions; nothing below changes until they're answered.
- [ ] **The user's mark-up of the [Opening paper map](https://claude.ai/artifact/PmTDysdYYuw62Tf8AyZ3SE)** (2026-12-10, second drawing, source `tools/opening-paper-map/`): the whole segment on one sheet to scale, the built maps as pictures and each unbuilt stop sized from its contents. The first drawing (three layouts, a small circle per unbuilt stop) was too small and too thin. It raised six questions, listed on the page: the unbuilt stops are the big ones, the walk back from the battery, the waterworks in two halves, the cliff road against the built courtyard, a direct ward-to-gorge path, and the district's width. The agreed sheet becomes the district.
  - The user's first notes (2026-12-10), now on the sheet: the yard is a practice build and will change, so its shape and place are free; the opening happens round a larger academy and the sheet had nothing round the courtyard, so the plateau now holds a first campus inside one wall (buildings and names are placeholders); views of one stop from another must work in the game's camera, and by [level-design rules 18 and 23](../campaign/level-design.md) none of the drawn ones did, so each lookout now shows its one screen and the two far views are marked as needing a camera pull-out. The user's answers (2026-12-10): the camera [may pull out at some sections](../decisions/design/2026-12-10-camera-pulls-out-at-lookouts.md); the campus is a lean, not a decision: "mostly some fronts as you walk between some areas. Maybe some separate buildings outside of the main core." The sheet now draws both. Drawn to scale, a pull-out to three times reaches two screens: enough above the infirmary, not at the harbor stair or the ward line's back gate, so those two stops need tightening or a reveal in steps.
  - The user's second notes (2026-12-10) and the third drawing: "too much random walking here, particularly between 2 and 3", which was a long direct return with few spells in hand ([level-design rules 24 and 25](../campaign/level-design.md)), and the spreading gorse fire [is not strong enough to fix the layout](../decisions/design/2026-12-10-waterworks-fire-creatures-not-spreading-fire.md). The sheet is re-laid: the battery at the east end of the ward line above the gorge, the cistern beside the main gate, the harbor under the west cliff below the yard, the cliff road as a ledge round the plaza's sea wall. Walking falls from 13.1 to 9.1 minutes and retraced ground from 30% to 17%; the battery to the ward line is 60 s of new ground. Waiting on the user: may the battery leave the coast, and does the harbor work under the west cliff. Open on the sheet: the infirmary to the battery is 94 s with one element; one courtyard pass is gone; the ledge has to be added to the built courtyard; why fire creatures come to the cistern.
- [ ] **Test the pull-out once** before a stop relies on it: the courtyard's upper terrace looking down on the plaza.
- [ ] **The opening's places from the kit** ([flexible building](../explorations/2026-11-23-flexible-building.md)): the courtyard first, traced from plan D (rev 17) into a scene in the map editor, with the kit growing as the trace needs it (the step list is in the [kit-courtyard thread](kit-courtyard.md)); then a loose paint-over of its greybox for the dressing. The kit needs ramps, sloping roads, larger free curves, wall variants and fountain, statue and tower pieces (the trace's list).
- [ ] **The map editor** the user and an LLM edit together: its own thread, [map-editor](map-editor.md). Places after the courtyard wait on it.
- [ ] The yard and the infirmary redone on the kit. Their plan-made levels stay as the layouts' reference: the yard passed flow (rev 3, 7/10), the infirmary flow (rev 7, 8/10).
- [ ] What the yard's rewrite dropped, for its dressing: the old blockout's 153 props and 21 scenery people (`client/src/art/extras.ts`), the old academy grey boxes (`client/src/art/massing.ts`, `?massing=off`), and `tools/segments/01-opening/yard-level.py` (superseded, still referenced by `extras.ts`, `rigs.ts` and `massing-shots.mjs`).
- [ ] The yard's open questions (`r5-yard-prompts`, `r5-yard-etched`, `r5-yard-soldiers`, in its chapter on the segment page).
- [ ] The rule for etched glyphs.
- [ ] The battery's repair beat: the well's third state (the `repair` animation is cut and waiting) and "press X to stabilize".
- [ ] The quiet beat's sound. Its proposal and prompts are in the playtest todo doc, not signed off yet.
- Superseded (2026-11-23): taking the courtyard, the infirmary and the yard through the pixel-era sense lint, sense critic and beauty stage. The courtyard passed sense (8/10, rev 17); its beauty rounds were reverted ([court read](../campaign/01-opening/court-read.md#beauty-in-the-game-2026-11-22)).

## How to work here

- **Places start from purpose, then pictures.** What the place is for and what connects to what comes first (the [campaign workflow](../campaign/README.md)). Then Codex draws the concept, one level at a time (world, biome, region, area), each level drawn with its parent's image as reference. Codex runs need no OK first. Then comes an LDtk blockout, and its screenshots guide the art. Buildings are environment at real size, never props. See the [map pipeline](../explorations/2026-11-16-campaign-map-pipeline.md) and [the academy as environment](../explorations/2026-11-15-academy-as-environment.md).
- `check:battery` and `check:yard` (pixel-game screenshots of the rooms) were deleted with the pixel game on 2026-11-30; the battery and the yard are sim only until they have 3D scenes.
- `?at=<checkpoint>` starts the battery part-way, for example `?at=well-failing`.
- Levels are written by `tools/segments/01-opening/battery-level.py` (the battery) and `python tools/place-plans/build.py <court-d|yard-d|inf-d>` (walk report, level, resolved scene, content build and check in one command; `yard-level.py` is superseded).
- Kit layouts: `python tools/kit/compile.py <patch-a|patch-b> [out.json]` compiles `tools/kit/layouts/<name>.py` into `game/packages/client/src/lab/kit-<name>.json`, or stops on any error (warnings print); the greybox page is `game/packages/client/kit3d.html` (`?layout=patch-b`), shot with `npm run shot:lab` in `game/`. Meshy pieces are fitted to `kit.json` by `tools/kit/fit.py` (Blender).
- PixelLab and ElevenLabs need the user's sign-off on the description; Codex and Meshy don't.
- Art comes from painted or generated sources (Codex, Meshy), never drawn in code; the beauty critic follows [the beauty rubric](../campaign/beauty-rubric.md).

## Done

- 2026-11-10 Defence towers, the battery's layout, driving, the turret's aim and pilot flame
- 2026-11-11 The battery as a lesson (no waves or timers)
- 2026-11-12 Beats 5 to 7: the well's flow, dry, infusion, the gate; feed lines and glyph paths
- 2026-11-13 The well rebuilt in 3D, its fall as a rigid-body sim; the second pass approved
- 2026-11-14 The drill yard (`#yard`)
- 2026-11-16 The route: Life first, one element per stop, eight stops; each stop's fight and creatures (designed)
- 2026-11-17 Merged to main (ad06e8c)
- 2026-11-21 The brief rewritten for the route
- 2026-11-22 The courtyard: seven art rounds plateaued at 6/10; restarted under [making a place](../campaign/making-a-place.md) with four structure plans
- 2026-11-22 The yard reworked as a blockout along the academy (130 × 100, grey-box ranges, stations wait before acting)
- 2026-11-22 The weapons section and the walks brainstormed; the board on the segment page; old layouts and the academy concept archived ([record](../archive/opening-segment-old-layouts-2026-11-22.md))
- 2026-11-22 The plan-made levels on main (court D rev 17, yard D rev 3, infirmary D rev 7; a7a87e7); the courtyard passed sense (8/10)
- 2026-11-22 Code-drawn art rejected (the user 1–2/10 against the critic's 6) and its five beauty rounds reverted; the beauty critic calibrated on the user's anchors; Magicka's camera and scale a hard cap
- 2026-11-23 The 3D pivot: a stylised 3D render chosen over pixel and painted; the spike drew the court in 3D (archived on tag `archive/kit-test-2026-11-23`)
- 2026-11-23 The pipeline compiler, steps 0 to 4 (the agreement check, plans as shape ops, what blocks is what's drawn, `build.py`, the yard)
- 2026-11-23 Square grid decided; the modular kit, rounds 1 and 2 (`tools/kit/`, `kit3d.html`, seven Meshy pieces fitted)
