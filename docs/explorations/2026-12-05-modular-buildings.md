# Modular buildings: a plan (2026-12-05)

**Status:** direction agreed 2026-12-05 ([design record](../decisions/design/2026-12-05-buildings-are-painted-masses.md); [the user's answers](#the-users-answers-2026-12-05)); only the wall art (A or B) is open, until the art test. Step 1's first slice is built: [step 1, first slice](#step-1-first-slice). Thread: [modular buildings](../threads/modular-buildings.md).

The user, looking over the courtyard: the terrain is made of pieces that fit, "so that we never generate impossible terrain", but "buildings are just these fixed meshes that we plop in". Large buildings "are very awkward to generate (the buildings on the north side look very weird and have awkward transitions), and it's going to be expensive to generate variations".

## What's wrong today

![The north side at the game camera](../reference/court-kit/court-north-2026-12-05.jpg)
![The north side from low down, with the wizard](../reference/court-kit/court-north-low-2026-12-05.jpg)

What a player sees on the north side is a model railway: a hall they tower over in spirit, loose towers beside it, and lawn and woods behind where an academy should close the view.

- **The scale is a prop's.** `setpiece.great-hall` is 26 x 12 u, which is 15.6 x 7.2 m, with three storeys of windows and a gatehouse. The library and workshops are 9.6 x 8.4 m. The [academy concept](2026-11-15-academy-as-environment.md) put a great hall at 35 x 22 m with 14 m walls. This is the fault the user named on 2026-11-14 ("you're trying to place buildings like its an asset instead of an environment"), back in 3D. The kit thread took the shortcut knowingly on 2026-11-24: "unique building set pieces for the hub's three landmark buildings, not modular facades, which the yard and infirmary may still need."
- **Nothing joins.** A set piece is a box on the paving. The bell tower, the beacon and the two gate towers stand beside the hall with a gap; the parapets stop near its walls; the road goes through its arch only because `room.py` has a hand-written passage for that one model (`PASSAGES`). No rule knows where a building's door, corner or wall is.
- **A bigger building gets worse, not better.** One Meshy model has one texture budget whatever its size. At 35 m the hall's windows would be a smear, and Meshy invents less on a long plain range than on a compact object.
- **Variation costs a whole model.** Another wing, a longer library, the same hall with a door on the other side: each is a new picture, 30 credits, a fit, and a new chance of a style that doesn't match its neighbours.

The terrain has none of these problems because a scene says *what* (this corner is the terrace at 3 m, this edge has a door) and the compiler picks pieces made to join. Buildings need the same.

## What the kit already has

More than it uses. A level with `edge: wall` is already a building mass on the corner grid: the compiler emits `edge.wall.straight` (plain or window), `edge.wall.door`, `edge.wall.chamfer`, `sweep.wall` along a curve and `joint.pilaster` at corners and every other bay; `room.py` already blocks it; pipes and glyph paths already know to stay off it. The courtyard doesn't use it because the renderer draws those walls as plain boxes with dark rectangles for windows (`wall()` in `kit-render.ts`), which is the code-drawn facade the user rated 1 to 2 out of 10.

So the data model is mostly there. What's missing is the art, a roof, the upper storeys, and rules for how a mass meets the things around it.

## The proposal

### 1. A building is painted, not placed

A building is a level on the corner grid, like a terrace: paint its footprint, then set three things on it.

```json
{"id": "b-hall", "glyph": "h", "name": "the great hall", "kind": "building",
 "style": "academy-gothic", "storeys": 3, "roof": "gable"}
```

Edge overrides say where the doors and the gateway are (`v: door`, `v: gate`), as they do now; everything else the compiler decides. The editor's paint, copy-paste, saddle check and room export all work on it unchanged. An L-shaped library, a hall with a courtyard in it or a range running off the map's edge are all just footprints.

**Trade-off:** walls follow the grid (straight, 45° chamfers, and rounds). The library and workshops are turned 70° to face the armillary today; as masses they'd face it with a chamfered or stepped front instead, or stay set pieces. The terraces live with the same limit and hide it the same way.

### 2. The compiler turns the footprint into bays

- **Bays.** Each straight wall run is cut into bays of 2 or 3 cells (2.4 m or 3.6 m). Any run of two cells or more divides that way, symmetrically, so no run ever needs a stretched or squashed piece. A storey is 4 m.
- **Storeys.** The ground storey, upper storeys and the eaves course are separate rows of the same bays, so a building is any height. Only the ground storey is seen in play (one screen shows about 6 m of a facade from 4 u away), so it gets the variants: plain, window, door, arcade. Upper storeys need one or two.
- **Joints.** A buttress or pilaster stands at every bay line and a pier at every corner, outside and inside. As with the balustrades' piers, every piece's cut ends sit under a joint, so the cut never shows.
- **Roof.** Worked out from the footprint (a straight skeleton gives the ridges, hips and valleys of any outline): slopes in a painted slate texture drawn to size, with made ridge tiles, eaves, dormers, chimneys and finials placed along it by rule.
- **Gateway.** `v: gate` across a mass cuts a passage through it, N bays wide, with the arch drawn to size as `arch.through` is and a made surround. `room.py` reads the passage from the scene, and the hand-written `PASSAGES` goes.
- **Towers.** A tower is a stack of made sections (base, shaft storey, belfry or lantern, cap) on a 2 x 2 or 3 x 3 cell footprint. It may stand alone or on a building's corner, where it replaces the corner pier and the roof ends against it. Tiny Glade uses towers the same way, to hide where roofs meet.
- **Hero inserts.** A building that should be remembered gets one unique made piece, N bays wide and as tall as its storeys, with flat sides on bay lines: the hall's gatehouse front, the library's portal. The modular wings attach to it. This keeps what single models are good at (an inventive centrepiece) and takes away what they're bad at (size and repetition).

### 3. How it meets its surroundings

Each of today's awkward transitions becomes a rule in the compiler, fixed once for every place:

- a parapet or retaining run that reaches a building ends in a newel against a bay line (the `run-end` check already wants this);
- paving is laid up to the wall (it already is, for set pieces);
- a door needs walkable ground and 3 u clear in front of it, and a stoop of `steps` where the floor is lower (the sense rule already exists for the pixel game);
- a building standing where the ground drops gets a plinth course down to the lower floor, as retaining walls stack courses;
- `facade-hides-play`: a warning when a mass taller than one storey stands south or east of walkable ground, between the camera and the players;
- `building-size`: a warning when a building's footprint or storey count can't be what its name says (a hall under 20 m).

### 4. Where the art comes from: the open risk

Facades drawn in code were rejected, so the bays must be made pieces. But separately generated Meshy models don't match each other in stone tone or style, and a wall of visible repeats is its own kind of ugly. Two ways to build a bay:

- **A. Whole made bays.** Each bay is one Meshy piece, wall stone included, fitted to its box and stacked. Closest to the rule as written. Risks: tone and course lines jumping from piece to piece, and the stone can't be laid continuously round a corner.
- **B. Painted wall, made features (recommended to lead).** The wall field and roof slopes are a tiling Codex-painted texture drawn to size in world space, so the stone never seams. Everything with relief is a made model set into it: window surrounds with their glazing, doors, buttresses, cornices, dormers, pinnacles. This is how the retaining walls already work (ashlar texture, a made niche, blind arches drawn to size), and those were approved; "procedural geometry with painted surfaces" was approved in 3D on 2026-11-23. Risk: a flat wall between made windows may read as the code-drawn facade again, unless the features are dense and deep enough.

Either way, a style's features come from **one Codex sheet per Meshy call, split afterwards** (`split_sheet.py`; eight parts came back clean from one 30-credit call), so the pieces of one style share one hand.

This is the question a test has to answer before anything else is built: **does a facade assembled this way read as one building at the game camera, next to the single-model hall?** One five-bay, two-storey building in a patch scene, built both ways.

### 5. Variation, and what it costs

A **style** in `kit.json` is a set of pieces plus its rhythm rules (windows every bay, a buttress every bay line, a door bay is wide, dormers every third bay). Variation then comes from:

| Lever | Cost |
|---|---|
| A new building in an existing style: footprint, storeys, roof kind, door places | free, seconds, in the editor or by an LLM |
| Rhythm and tint variants of a style | free |
| A hero insert for a landmark | one picture, 30 credits |
| A new style (rustic timber for a village, glass and iron for the infirmary) | two or three sheets, roughly 100 to 200 credits with retries |

Today every row above costs a full model. The first style costs more than the three court buildings did (about 90 credits); it pays back from the second building on.

**What an LLM writes:** a footprint, a style name, storeys, and door edges. It can make a dull building but not one with a window cut in half, a roof that misses its walls or a tower floating beside a corner.

**What stays a set piece:** true one-offs with no walls to speak of (the armillary, the beacon, the infirmary's well and tents, the greenhouse until a glass style exists).

**Not in this plan:** interiors. The footprint leaves room for them (a building's inside could later be its own scene, entered at its door), but nothing here builds one.

## Steps

Each step ends with pictures for the user; nothing is bought before step 2.

1. **Massing, no art, no credits.** `kind: building` in the scene format, bays, storeys, roof skeleton, gateway and corner towers in the compiler, drawn as plain untextured blocks (a grey box, labelled as one). A building tool in the editor. Then the courtyard's north side rebuilt at real size in a copy of the scene (`court-b`), so the user can judge scale, the skyline and how much play it hides at the game camera with the wizard beside it. This changes the court's layout: at 35 m the hall *is* the north edge, and the lawn behind it goes.
2. **The art test, one question.** A Codex sheet of features in the court's style, the user's OK on the picture, one or two Meshy calls (30 to 60 credits), split and fitted. The same small building built as A and as B in a patch scene, beside today's hall. The user picks. The Meshy credits expire on 2026-12-16, so this step should come before then.
3. **The first full style and the courtyard.** The rest of the academy style's pieces, a hero insert for the hall's gatehouse, the hall, library and workshops rebuilt as masses, the gate towers as tower stacks, the joining rules above as checks. The old set pieces stay in git and in `kit.json` until the user approves the replacement.
4. **Proving variation.** A second place built from the same style without new credits (the yard's ranges, per the academy concept), then a second style. The kit README and `making-a-place.md` updated, with the new rules on the veto list.

## The user's answers (2026-12-05)

1. **Masses at real size, set pieces for one-offs:** "yes that sounds correct".
2. **Wall art, A or B:** not answered; the user asked what a "bay" is (one vertical slice of a facade between two buttresses, usually one window or door, 2.4 m or 3.6 m wide). Open until the art test (step 2) shows both.
3. **The north side:** "Yes, the north side needs to be re-designed overall. This map is very much in a prototyping stage. Right now the design has some awkward elements like how its not clear how it's connected to a larger school. My sense is that this is like the southern outcrop, and the overall academy is to the north." (The user wrote "southern outcropping".) So `court-b` is a first massing, and a real redesign (three plans) comes after.
4. **Interiors out of scope for now:** yes.
5. **Library and workshops:** "Yes they should be" masses.

On what a mass is: "in my head this becomes a bit more like how you'd build in the sims or something like that, you can draw walls, place windows, doors, roofline". Agreed reading: painting a footprint is The Sims' room tool (walls appear round the floor), then you click a wall section to make it a door, window or plain, and pick the roof. The difference is that windows, pilasters and roof fill in by rule, so a building looks finished when painted and only overrides are placed by hand.

## Step 1, first slice

Grey boxes only, no credits. A level with `kind: building` gets square corners, bays of 2 or 3 cells, a door or window per bay, a roof and its storeys from its eaves height ([code record](../decisions/code/2026-12-05-building-bays-and-roofs.md), [scene format](../../tools/kit/README.md#the-scene-format)). Not built yet: the gateway, towers, the editor tool, the joining checks, the library and workshops as masses, the north side's redesign; see the [thread](../threads/modular-buildings.md).

![The north side of court-b, wide](../reference/court-kit/court-b-north-2026-12-05.jpg)
The north side of `court-b`: the great hall's two ranges and the west lodgings at real size, where the set-piece hall stood.

![court-b at play height](../reference/court-kit/court-b-play-2026-12-05.jpg)
The same side at play height, the wizard by the west range, to judge how much of the court the mass hides.

![The test patch](../reference/court-kit/patch-buildings-2026-12-05.jpg)
The test patch: a gabled hall with a door, an L-shaped range, a lodge with a diagonal front and a wing standing over a drop.

## Related

- [Flexible building](2026-11-23-flexible-building.md): the kit's reasoning (corner data, swept sections, the LLM arranges and code places), which this extends from ground to buildings.
- [The academy as environment](2026-11-15-academy-as-environment.md): real sizes, far sides only, what the camera shows of a facade.
- [The courtyard on the kit](../threads/kit-courtyard.md): where the set-piece buildings came from.
- [Making a place](../campaign/making-a-place.md): the rule that buildings aren't drawn in code, and the veto list.
- `tools/kit/README.md`: the scene format and the checks.
