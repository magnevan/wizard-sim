# Building the first world: a review and a way to work (2026-12-10)

**Status:** a proposal for the user. Nothing here is decided except the one change listed under [Changed in this session](#changed-in-this-session). The five questions at the end are what's needed to start.

**Question** (the user): "we have two sort of prototype maps, one for the infirmary and one from the yard. However, we don't have any of the connecting pieces and there's lots of gaps missing." What steps build out the first world, what does the work so far need, and how should agents be used to do it?

**How it was reviewed.** The docs (vision, the campaign workflow, the opening's brief, district and threads), the two kit scenes rendered from above and at the game camera at every gate, and the code that joins rooms. Pictures: [the courtyard from above](../reference/opening-world-review/court-top.jpg), [the infirmary from above](../reference/opening-world-review/infirmary-top.jpg), [four gates at the game camera](../reference/opening-world-review/gates.jpg) (the infirmary's north and east gates above, the courtyard's east and west gates below).

## What a player gets today

You start on the courtyard's plaza under the armillary. It's a handsome hub. Every road out of it ends: the west road stops at two piers on a lawn, the east road stops in a rounded cap facing a wall of firs, and the north gate and the sea landing do nothing. If you find the infirmary (from the menu), it's the best-looking place in the game: tents round a choked well, fields, a cove, people. You cut the vines, Life arrives, and the road out puts you back on the courtyard's plaza.

So there are two places and no world. The 65-minute opening has never been walked for more than one stop at a time, and since the pixel game was retired the yard and the battery, whose lessons are built, can't be seen at all.

## What's strong

- **The single-place pipeline.** Read, three plans, walk report, critics, trace to the kit, review page. The infirmary shows it works: plan H is a better place than plan D, and the reason is on record.
- **The level-design principles** ([level-design.md](../campaign/level-design.md)), above all 15 to 23, which were learned in this camera and aren't in any book.
- **The kit as data.** A scene is one JSON file a person edits in 3D and an agent edits through a CLI, and the compiler refuses broken joins. That's the right base for agents.
- **The infirmary's look.** Meadow, weathered paving, grown plants, water. It's the art target for everything outdoors.
- **The walks are already designed on paper:** leave, middle, arrive; a landmark on every road; the hub changing each pass ([the walks](2026-11-22-weapons-yard-and-walks.md#2-the-walks), approved 2026-11-22).

## What's off

1. **The route can't be walked.** The 3D game has the hub and one of eight stops. The courtyard's west gate leads to the yard and the infirmary's east gate to the battery, and neither has a 3D scene, so the game falls back to the courtyard (`scenarioOfRoom`). The courtyard's east gate led to the battery too, skipping the infirmary that stands on that road (fixed below).
2. **Arriving ignores where you came from.** A room has one set of start markers. Walk back up from the infirmary and you appear on the plaza, not at the east gate. There's no notion of a seam: which gate of one place is which gate of the next.
3. **The two maps don't agree on the world.**
   - *Height.* The courtyard puts the sea at -6 m and its roads at +6. The infirmary puts the sea at 0 and its forecourt at 3.5. Read together, the road from the east gate to the tents drops 8.5 m, and no map holds that descent.
   - *Size.* [The district](../campaign/01-opening/district.md) draws each stop as a dot 12 to 22 u across, with the courtyard and the infirmary 97 u apart. The built rooms are 204 x 162 u and 176 x 102 u. Placed where the district puts them, they overlap. Its walk lengths (189 u for walk A) were measured between dots, so they're wrong by about a room.
   - *Compass.* The district has you reach the infirmary from the west with the sea 90 u further south. The scene has you arrive from the north with a cove on its south edge.
   - The district is also still marked a proposal, waiting for a look since 2026-11-22.
4. **Exits don't read as exits** (principles 2 and 19). A road that's about to take you somewhere should show it: a gatehouse, the road dropping away, smoke over the next place. Both maps are rectangles that end in a straight line, and past the line there's nothing.
5. **Two looks, 45 seconds apart.** The courtyard was dressed before the meadow, the weathered paving and the grown trees existed: a flat lime lawn, bare brown earth under firs and purple trees. The infirmary is birch, cherry, wild flowers and worn stone. They read as two games.
6. **Depth has run a long way ahead of breadth.** The infirmary has had rounds on dirt, water, people and night lighting. Six stops and all seven walks have no map of any kind. The rule that caused it is a sound one for a single place ("one stop deep at a time", 2026-11-22) and the wrong one for a world, because a world's problems are at its joins and nobody finds them until two places meet.
7. **The kit can't say a road yet.** It has no ramps or sloping roads (the opening thread's own list), and the walks are mostly slopes: the academy stands 12 m over the sea.
8. **The board is stale.** The segment's board last changed on 2026-11-23, before the 3D kit; it shows the infirmary's dressing as "later". [Work in progress](../work-in-progress.md) lists eight reviews waiting on the user across five areas. The user's attention, not agent time, is the limit on this project.

## The steps

The change in one line: **build the world by tier, not by place.** Take every place on the route to the same rough level, walk it end to end, then raise the whole route one level.

### Tiers

| Tier | A place has | Proof it's there |
|---|---|---|
| 0 Footprint | An outline in the district map, its seams, a size target | The district check passes |
| 1 Grey-box | A walkable kit scene: terraces, stairs, roads, the landmark as a box | Compiles with 0 errors; the route bot crosses it |
| 2 Playable | Its beats scripted with stand-ins; prompts in placeholder words | A scripted run finishes it; the user has played it once |
| 3 First art | Made pieces for the landmark and buildings; ground, plants and dressing **by rule** | Shots along its journey; no hand-placed dressing yet |
| 4 Polish | Hand dressing, people, effects, an hour of day | The beauty rubric, the user's marks |
| 5 Finish | Sound, tuning, a four-player pass | The segment's stage 7 |

**The rule:** nothing on the slice goes two tiers past its neighbours. The infirmary is at 4 and its neighbours are at 0, so it waits.

### In order

1. **Pick the slice.** The route as far as the lessons are already built: courtyard, yard, courtyard, infirmary, battery, with walks A and B. About 25 minutes, three of the eight stops, the hub and two roads. It ends on the battery's fight, which is a real ending.
2. **Redraw the district from what's built, and make it the contract.** One map with one height datum (sea = 0) and one north. Each place is its real footprint. Each join is a **seam**: a point, a width, a height and a heading, owned by the district and matched by a gate marker in each scene. A check fails when a scene's gate disagrees. This is the 2026-11-22 proposal ("seams are fixed contracts") that never got built, and it's what lets several agents build places at once without breaking each other. Rooms keep their short load at the gate for now; because seams line up in world space, streaming can come later without redrawing anything.
3. **Arrive at the gate you came through.** A seam names the start markers on its far side.
4. **Give the kit roads.** A `road` object: a line with a width, sloping between the heights at its ends, with verge, kerb and edges (hedge, wall, bank, wood, cliff) by rule. Then ramps. Without this, walks are hand-built terraces and cost as much as places.
5. **Grey-box the slice to tier 1.** The yard from its plan D by `trace_plan.py`. The battery needs a plan spec first (it was written straight to LDtk). Walks A and B as road scenes. The courtyard and infirmary get their gates moved to their seams.
6. **Hook up what's built, to tier 2.** The yard's and battery's lessons already run in the sim; they need their markers in the new scenes and stand-in props. Walks get their three beats as stand-ins: a cart, a lookout, the thing to try your new element on.
7. **Play the slice, start to finish.** This is the first real playtest of the opening. Expect it to send things back: lengths, where the infirmary sits, whether the yard comes before or after the briefing. That's what it's for.
8. **Write down three biomes** from what the user has already approved: the academy's plateau (dressed stone, clipped green), the coast road (the infirmary's meadow, birch and worn paving), the battery's burnt ground. Each is a recipe: ground, edge, trees, scatter, lamps, wear. Walks are dressed by recipe.
9. **First art across the slice (tier 3).** The courtyard's grounds move to the meadow and grown trees. The yard and battery get their landmark pieces. Roads get their recipe. The edge of every map gets a far layer: sea, the next hill, the armillary's beam from every road.
10. **Then polish** resumes, the infirmary first since it's nearly there, and stops 3 to 7 start at tier 0 with everything the slice taught.

### Walks are their own kind of place

A walk doesn't need three plans and four critics. It needs one sheet: the two seams, the length in screens, the height it gains or loses, its biome, its three beats (leave, middle, arrive), the one view it's built round, and what's visible of the next stop from its last turn. One agent can build a walk to tier 1 from that sheet in a session.

## Working with agents

What makes agent work go wrong here is shared files and unclear "done", not skill. So:

- **Lanes with owners.** *World* (the district, seams, grey-box scenes), *kit* (compiler and renderer features: roads, ramps), *gameplay* (sim scripts per stop), *art* (pieces, recipes, dressing). One lane per session. A kit session never edits a scene to work round a gap; it's told the gap and fixes the kit.
- **One writer per scene.** A scene file has one session at a time. `kit.json`, `trace_plan.py` and `compile.py` are shared and are where branches collide; changes to them go in small, merged often.
- **A work order per job,** short enough to paste: the place and its target tier, its seams (from the district), what it may and may not touch, the checks that must pass, the shots to hand back, the credit budget, and what to do when blocked (file it and go on, or stop). An agent that's given a tier can tell when it's finished.
- **Checks an agent can run itself.** The ones that exist (compile, `room.py`, `content:check`) plus two new ones: the **seam check**, and a **route bot** that walks the slice from the first start to the last gate through every room and reports the time and where it got stuck. With those, "is the world still joined?" is one command, and it can run on every push.
- **Review by walking, at tier gates.** Rather than a page of boxes per feature, the user plays the slice at each tier and pins what's wrong. Agents carry on with their own pick on anything reversible and stop only for what isn't: Meshy credits, canon, a pillar, anything a player would notice that the user hasn't seen.
- **A limit on open reviews.** Three at most on [work in progress](../work-in-progress.md). A fourth waits until one closes.
- **Parallel where it's safe.** Once the district is the contract, the yard, the battery and the two walks can be grey-boxed by four sessions at once, with a kit session beside them. Before it's the contract, they can't.
- **Cloud sessions need a set-up.** This review ran in one. The kit compiler needs `shapely` and `scipy`, and the picture scripts need a Chrome path and `--no-sandbox`; neither was there. Blender isn't, so fitting models (`fit.py`) stays on the user's machine. Layout, grey-box, sim and checks all work in the cloud once the set-up is saved.

## Where this bends the existing rules

- **"One stop deep at a time"** ([staying on track](../campaign/README.md#staying-on-track), 2026-11-22) becomes "one tier at a time across the slice". This is the main change and it's the user's to make.
- **The stages in [making a place](../campaign/making-a-place.md) stay** for stops. Walks get the lighter sheet. The grey-box painting step stays, moved to after the slice has been played, so layouts that change aren't painted twice.
- **No pillar bends.** Pillar 5 ("told through places") is the one this serves: places only tell a story in order.

## Changed in this session

- **The courtyard's east gate leads to the infirmary** (`sim/src/court.ts`, its test). It led to the battery, which skipped the stop the user placed "just outside on that road" (2026-11-22) and, with no battery scene, reloaded the courtyard. Now the two built maps join one way by walking. Checked by the sim's tests, not walked in a browser.

## Questions for the user

1. **Tiers across a slice** in place of one stop deep at a time?
2. **The slice:** courtyard, yard, infirmary, battery and walks A and B?
3. **Loads at gates for now,** authored in one world space so streaming can come later?
4. **Where does the infirmary sit?** The scene says south of the main gate's road on its own cove. The district says east, inland. The redraw needs one of them; my pick is the scene, since it's the one that's been looked at and liked.
5. **May polish on the infirmary pause** until the slice is at tier 2?
