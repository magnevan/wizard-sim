# Concept generation

Concept art from the Codex app's image model, which the user's Codex subscription pays for. Since 2026-11-16 this is the main source of concept art for map layouts, places and asset ideas, replacing SVG layouts filled with PixelLab assets. **Nothing generated here ships in the game.** It's for inspiration: layouts, new kinds of asset, and ideas to mix between images. See the [campaign map pipeline](../../docs/explorations/2026-11-16-campaign-map-pipeline.md).

## Running it

```bash
tools/concept-gen/gen.sh <prompt.txt> <out-dir> [reference images...]
```

- The prompt file asks Codex to generate one image and save it under a given name in the current directory (copy one from `prompts/`).
- Reference images are attached with `-i`. Pass the parent level's image first (the region for an area, the district for a close-up) so the places stay consistent, and a camera reference second (`docs/reference/battery-layout-pixel-art-test.png` for game zoom).
- It finds `codex.exe` inside the Codex app (`Get-AppxPackage OpenAI.Codex`), or uses `$CODEX_EXE`. It writes a log beside the image and stops after 15 minutes.
- One image takes about 5 to 8 minutes. Several can run in parallel; five at once worked on 2026-11-16.
- Results go somewhere outside the repo first (a job's `tmp/`). Keepers are saved as JPG in `docs/reference/<topic>/`, and the PNG originals and prompts in the gitignored `.reference/` folder (keep every result).

## The prompt log

`prompts/<date>-<topic>/` holds each batch's prompts as sent. Note what worked under the batch below, so the next prompts start from it.

### 2026-11-16, element order

The district and five close-ups for the [element order brainstorm](../../docs/explorations/2026-11-16-element-order.md). References: the user's `academy-harbor-district-concept.png` and `wizard-academy-with-training-grounds.png` for the district; the district plus `battery-layout-pixel-art-test.png` for each close-up.

- A numbered list of waypoints in reading order came out as one road with every waypoint readable.
- "Show the place as a playable level: generous open ground for a fight between four small wizards..." gave open fighting floors with walls and cliffs as edges at game zoom.
- The model adds good unasked-for ideas (the stepped dry basin, seven coloured channels from the armillary, crystal-backed wolves). Leave room for that by describing what's wrong at a place, not every prop.
- Scale is loose: buildings are large next to the paths and figures. Read sizes off a blockout, not the art.
- Close-ups don't keep the district's geography (the ward line sits beside the academy in its close-up), even with the district attached.

### 2026-11-16, element order round 2

A new district from round 1's district plus the user's harbor concept, then seven close-ups from the new district, and a machine sheet from two close-ups. Nine images, all usable; seven ran in parallel in about ten minutes.

- "Arranged so that every road starts and ends at the courtyard" and "roads leave the academy like spokes" gave the hub shape asked for. Placing each place by direction (behind, to the left, at the bottom) worked.
- Describing what a machine is *for* (lifting water from the gorge to the cistern; conduits to the healers' tools) made the close-ups read as working systems, which round 1's images didn't.
- Naming the action in progress (a wizard feeding fire into a socket, washing an anchor clear) puts the fix itself in the picture, which is the most useful thing for a stop.
- A sheet of eight objects in two rows (working above, broken below) came out clean and consistent: a good way to explore an asset family.
- Battle scenes crowd fast; ask for fewer figures if the layout matters more than the drama.

### 2026-11-16, encounters

Fourteen images for [the opening's encounters](../../docs/explorations/2026-11-16-opening-encounters.md): four creature sheets, a boss sheet, academy buildings, ground materials and the wilds beyond the ward (eight in parallel), then six fight moments made from each place's close-up plus the matching creature sheet.

- Creature sheets: one row on a parchment-grey ground with a small wizard at the left for scale gave consistent sizes. "Real animal first, crystals second" kept the beasts believable.
- A creature's design drifts between sheets (the aurochs became a bear-bull on its own sheet). Pass the sheet you want kept as the reference, not a description.
- Fight moments: "readable like a gameplay screenshot: a modest number of figures, each clearly separated" fixed round 2's crowded finale. Describing the question being answered (a volley breaking on a barrier, a ram stunned on a wall) makes each image explain its stop.
- Three references per call (place, creature sheet, second sheet) worked.

### 2026-11-16, warband sprites

Two tries at game sprites instead of concepts, for the [warband art](../../docs/explorations/2026-11-16-warband-art.md): the five small goblins facing the viewer, and one raider in eight directions. References: a PixelLab sprite upscaled with nearest-neighbour on magenta, plus the warband concept sheet. Both lost to PixelLab drawn at 32 px.

- "Match its pixel-art style exactly" copied the look but not the scale: the five came back with about 100 px of detail each and no clean grid, so they can't be shrunk to 30 px.
- With a small sprite as the reference, the turnaround kept a real grid (about 40 px figures) and held the character through eight directions, in the requested order. It invented a curly strap on the sack.
- A magenta background makes yellow-olive look green. Judge colours on the game's ground, not on the key colour.
- A six-frame death strip from the 32 px sprite (8x on magenta, two facings): a real grid (about 8.7 px), all six beats as numbered, and good invented detail (spilled coins, the blade flying). The character drifted rounder and bigger-headed. Converting needs about 64 colours, or the blue hood merges into the green.
- Inputs for image-to-3D (`tools/sprites-3d/prompts/meshy-*.txt`): asked for a smooth turntable-style render in an A-pose on white, with the pixel sprites as design references only. Both came back clean (a front view, and front, side and back on one baseline) and on-model.
- `gen.sh` also runs code prompts: `tools/sprites-3d/prompts/codex-model.txt` had Codex write a whole Blender model script to a given skeleton, and it ran Blender itself to test it.

### 2026-11-17, wizard arms

Prop sheets for the wizard's conjured weapons and guards, for the [warband art](../../docs/explorations/2026-11-16-warband-art.md) review. References: the approved goblin weapon sheet (`tools/sprites-3d/input/roster/weapons.png`) for layout and finish, and the wizard's model sheet (`wizard.png` beside it) for style and size. Each set comes in two directions: A made of the element, B forged with the element as an inlay.

- Both weapon sheets came back clean, on white and in the goblin sheet's finish, in about a minute each. Codex put long weapons lying flat along the bottom on its own.
- "Made of its element" turns weak shapes literal: the flame sword became a torch, the maul a mushroom. Water and Cold both turn pale blue unless their colours are told apart ("deep blue" against "cyan").
- Scale on a sheet is loose even with heights given against the wizard; set sizes when the prop goes in the hand.
- Four at once: the computer ran low on memory and the runs were stopped. Two weapon images survived (one only in `~/.codex/generated_images/`). Run two at a time while other heavy work is open.
- Round 2 (the user: they are magical conjurations, unlike the goblins' gear): the references were the wizard's sheet plus sheet A, and the goblin sheet was dropped. "Not made by any smith ... no wood, leather, rivets or forged metal" kept everything elemental. Naming each draft's fault ("must read as a sword, not a torch") and giving each element a colour of its own fixed them in one try. Two at a time, then one, ran in about three minutes with no memory trouble.
- A "ward of light round a small solid core" gave translucent, more spell-like shields, but most of each is glow (shader work), not mesh.

### 2026-11-21, elemental weapons

Nine sheets of weapon variants for [elemental weapons](../../docs/explorations/2026-11-21-elemental-weapons.md), written by `tools/weapon-variants/prompts.mjs`, with the approved `docs/reference/wizard-arms/weapons-a.jpg` as the reference (plus the wizard's model sheet for the Healing hands). Nine runs, five at a time, about 15 minutes in all; all 50 cells usable.

- A grid of six ("an even grid of 3 columns and 2 rows ... in reading order") came back in the asked order every time and slices cleanly by its emptiest columns and rows (`slice.py`).
- One fixed motif per element across every prompt (Water a blue ribbon, Earth bolted stone plates...) gave a consistent visual language across sheets, and "give each added element its own part of the weapon" kept pairs and triples apart.
- The first five runs again lost their saves under load ("node_repl failed"); their images were in `~/.codex/generated_images/<session>/`, identified by looking. The second batch of four saved normally.

### 2026-11-22, the yard and the walks

Five images in parallel for [the weapons section and the walks](../../docs/explorations/2026-11-22-weapons-yard-and-walks.md), all usable, about eight minutes. The yard and the armoury from `area-courtyard-start.jpg` plus the camera reference; the district's roads from `district-v2.jpg` alone; two road close-ups from the district plus the camera reference.

- "The academy's buildings are the edges of the space at their real size: tall three-storey ranges whose walls rise off the top of the frame" gave buildings at a believable scale for the first time.
- Listing the stations "in order, each hugging the foot of the buildings" kept them in a row along the range, which is the academy concept's route.
- A road drawn "diagonally from the top left to the bottom right" with a named moment at each point made a walk readable as a level.
- Asking for "roads that are longer and get more room" moved the district's geography even with "keep its geography exactly"-style wording. Use the image for the moments on the roads, and settle the layout in the space diagram.

### 2026-11-23, the map editor

Two images in parallel for the [map editor spec](../../docs/explorations/2026-11-23-map-editor.md), both usable, about two minutes. The reference for both was a greybox shot of patch B (`npm run shot:lab -- <dir> 30,24 --page kit3d --query "layout=patch-b&view=60"`). The first batch of UI art, after the user's "For UI elements you can use codex to generate art".

- A UI mockup laid out panel by panel ("a slim tool bar down the left edge with seven icon buttons… beside it… across the top…") came back in exactly that layout, with short legible labels and the reference level redrawn in both the plan and the 3D view.
- It drew the plan as the pieces seen from above, not flat terrace colours as asked, and it rewrote the given chat lines slightly. Say "flat colour regions only" if the flat look is wanted.
- An icon sheet of "12 icons in 3 rows of 4… each centred in its own equal square", with the action named in brackets after each picture, came back clean, in one style, and in the asked order, ready to cut.


### 2026-11-24, foliage

One ground texture for the [procedural foliage](../../docs/explorations/2026-11-24-procedural-foliage.md) lab: warm paving flags (`tex-cobble`), with the courtyard concept attached.

- Asked for "warm rose-tan, a mid tone, clearly darker than cream", it came back brick red and about nine rows across. The game's copy is re-toned locally (half its colour kept, half replaced by its brightness in a tan, then lightened). Name the colour by pointing at the reference ("the same colour as the floor in the attached image") and ask for more, smaller flags next time.
- Two sprite sheets for the plants (`blossoms`, `leaves`), each "a 4 by 4 grid of sixteen separate ..., each centred in its own equal square cell" on a flat key colour, with one line per row saying what its four cells hold. Both came back exactly as laid out, first try, evenly spaced and clean to key. Asking for the subject "in greys only, like a monochrome value study" (leaves) or "pure white petals shaded in soft cool greys as if made of white porcelain" (blossoms) gave value maps the game can colour itself. Use green for a key under flowers and magenta under leaves.
- A third sheet, `spikes` (lavender, delphinium, foxglove, hanging wisteria), in the same layout and the same "white porcelain" wording: again exact on the first try. "Chunky florets large enough to read from far away" kept them readable at game size.

### 2026-11-29, lightning

Four concept sheets for Lightning's casts (`prompts/2026-11-29-lightning/`): each with a stand-in frame from the effects lab (`ref-*.jpg`) and Water's ring sheet for the style. All four drawn well in about eight minutes in parallel, but Codex's file tools timed out and nothing was saved where asked; the images were in `~/.codex/generated_images/<session id>/`, matched to their prompts by the session id in each log. Naming the colour against a neighbour ("pale lavender, cooler and bluer than Arcane's magenta") kept the sheets off Arcane's pink. Round 2 (`-2`, bolt-focused: arc styles, chains, a bolt's anatomy, with the first sheet attached) came out clean but plain; the user: "none of these concepts are good". Round 3 (`-3`: channel structures, ionised air, and six of Codex's own; only the game's frame attached) came out far more varied: attaching an earlier sheet pulls the model back toward it, so leave it off when the ask is "more interesting". The fallback for Codex's failed saves (the image from `~/.codex/generated_images/<session id>/`) is scripted in the job's generation script.

### 2026-11-24, waterfall

Five images for the [waterfall thread](../../docs/threads/waterfall.md): four styles of fall painted over one grey-box of the real spot (the editor's `view` in the game camera, plus the courtyard concept), and a parts sheet from the concept alone. `make.py` writes the prompts. All five saved on the first try, five in parallel, in about two minutes.

- Saying what is missing ("the stream simply stops... the bare brown rock face in the middle is where it belongs") and calling the fall "the subject of the picture" put it exactly in the gap, with the rest of the layout held in all four.
- One paragraph starting "Style:" was enough to get four clearly different falls from the same scene and camera: a good way to compare styles in place.
- The model matched the water round the fall to each style on its own (flat swirls for the ribbon, realistic chop for the veils), so judge the fall, not the sea.
- The parts sheet ("top row, the parts... bottom row, the same parts assembled... at three sizes, a tiny wizard for scale") came back as laid out, with no labels. The "eight wizards tall" fall is nearer five: scale by wizard is loose.

### 2026-11-24, road

Four images for the [road stones](../../docs/explorations/2026-11-24-road-stones.md): a larger road tile, two sheets of separate stones (kerb blocks, setts) and a paint-over of the court's road. Reference: `court-free-a-2026-11-22.png`, and for the paint-over our own screenshot first.

- "About thirty stones across the image" gave a tile that can cover 9 u, and it tiled as drawn with no visible seam. It came back as coursed rows, not the scattered cobbles of the first tile, and pinker than the court; the game re-tones it.
- "A sheet of sixteen separate kerb stones on a plain flat magenta background, in four rows of four, each seen from straight above" came back exactly as laid out, every stone different, and cuts cleanly (`tools/kit/stones.py`).
- "Repaint the first image with the same camera, the same buildings... changing only how the cobbled road is laid" kept the whole scene and changed only the road: a good way to get a target picture for one material in place.

### 2026-11-25, spell fire

24 images for the [Fire spell concepts](../../docs/explorations/2026-11-25-spell-concepts-fire.md): the Fire spray in seven styles, floors and rings for the leaders, two layer sheets. `make.py` writes the prompts (a fixed scene paragraph plus one "Style:" paragraph); every scene prompt repaints `tools/port-3d-review/img/plaza-26.jpg`.

- One "Style:" paragraph in a fixed scene gave seven clearly different fires with the court, camera, wizards and goblins held in every image, as the waterfall batch found. About four minutes each.
- The first five in parallel all failed to save ("the file tool stalled"), but every image was in `~/.codex/generated_images/<session>/`, and each log names its session id, so they map back to prompts without guessing. Four at a time then saved normally.
- "A burning patch... one connected patch, not a pile of separate fires" still came back as a campfire with one tall flame. Describing the wanted shape instead ("a low, wide carpet of flame covering the whole patch evenly, like burning oil spilled on the stone: many short flame tongues of similar height, knee-high at most") fixed it.
- Naming a cone's angle and length against the wizard's height gave roughly the right fan; the model makes the far end lobed (a heart shape) unless the style names straight streaks running to the cone's edges.
- The breakdown sheet (five parts in a row, four below, the assembled effect wide across the bottom, a tiny wizard for scale, on flat dark grey) came back exactly as laid out with no labels, from the scene image alone.
- Two runs of one prompt into the same folder overwrite each other's log; give each take its own folder.

### 2026-11-25, spell tone

17 images for the [spell tone concepts](../../docs/explorations/2026-11-25-spell-concepts-tone.md): the Arcane beam, the Earth rock in flight and its impact, and the Cold nova in the chosen toon family, one alternative each (crisper or chunkier), and a family sheet with all four spells. `make.py` writes the prompts; every scene repaints `plaza-26.jpg` with the chosen `fire/toon-spray-2.jpg` attached second as "the style every spell in the game is drawn in". All saved; four at a time, about four minutes each.

- The second reference carried the family well: bright core, toon body, rim and floor light came back on every element without restating them per element.
- "A thick, white-hot core... surges... halo" gave thin lasers and a wide pink wash. Saying what it must not be ("not a thin laser: a thick, heavy rope of plasma about as wide as the wizard's hat") and where the light goes ("in a narrow strip under the beam only") fixed both; "swellings racing along it" can turn into a string of beads.
- Earth dust disappears on the warm floor unless asked for "darker ochre-brown than the floor"; name the value, not just the colour.
- "Chunkier" barely changes a rock, and on an impact turned the shards into floor slabs (reads as a quake). "Crisper" gave a real alternative on the nova.

### 2026-11-26, fire element (breakdowns)

The first try of concept art as breakdowns (`docs/explorations/2026-11-26-spell-effects-lessons.md`, section 7) for Fire's element pass: one parts sheet and five storyboards (burst, ring, patch, Burn, Burning), each with two references: a frame of the approved spray and its flame flipbook (`fire-burn.png`). Kept as `docs/reference/spell-concepts/fire/el-*.jpg`. Five of six came back on the first try, three in parallel; Burn on the second (below).

- A storyboard ("N panels in one row, left to right in time, the same camera... the panels: (1)... (5)") kept the camera, the scale and the characters steady across panels, and every beat landed in order, aftermath included. It reads like a motion breakdown, not a splash painting.
- Telling it that every flame is one of the attached flipbook's sprites carried the approved look into each cast: none came back as one sculpted volume.
- The parts sheet ("each building block alone on black, a short life strip of four to six frames") gave clean rows to rebuild from, and asked-for new parts (a hollow ring flame, a wave-front segment, a scorch cooling) came out as usable as the copied one.
- Sizes need saying in game terms (metres, wizard heights); the ring came back a little wide, so read radii off the sim, not the art.
- Words about hurting yourself trip the image model's filter: "sets him alight... a desperate, self-harming spell" was refused (self-harm, violence). The same look as "a mantle of fire around himself" passed.

### 2026-11-26, fire patch take 2

One storyboard (`prompts/2026-11-26-fire-patch/story-patch-3.txt`) with three references: a frame of the gas patch (take 1), a frame of the gas ring, and `el-story-patch.jpg`. It asked for the patch's life with the user's notes on top and five close-up variations of the burning stage below, which worked well as an idea sheet: each variation came back distinct. First try; kept as `docs/reference/spell-concepts/fire/el-story-patch-3.jpg`.

### 2026-11-28, Arcane under rule set D

Two idea sheets of six panels (`prompts/2026-11-28-arcane-d/`): the charged nova and the dispel, each with a frame of what's built and the approved shockwave sheet as references. Both came back in about two minutes, in the asked order, all twelve ideas distinct; kept as `docs/reference/spell-concepts/arcane/arcane-charge-1.jpg` and `arcane-dispel-1.jpg`.

- Saying what a co-op partner must read ("roughly how full it is and how far it will reach") made Codex add a faint ring at the release's reach to every charge panel, unasked.
- Giving the wizard some held magic to lose (a blue ward glow, gold haste motes) made each dispel idea show what's taken off, not just a flash.

### 2026-11-29, Earth's four casts

Three idea sheets (`prompts/2026-11-29-earth/`): the Earthquake, the Geyser (each panel split into its warning and its eruption) and the Stone burst with Bruise (three ideas each on one sheet), each with a frame of the first pass and `toon-rock-3.jpg` as references. All three came back in a few minutes, in the asked order; kept as `docs/reference/spell-concepts/earth/earth-*-1.jpg`.

- Without being asked, every sheet drew the floor breaking as floor-coloured paving with dark earth only in the seams, and sandy ochre dust, where the first pass had dark stone slabs: a useful correction to take into the build.
- Splitting each Geyser panel into "the warning, then the eruption" worked: both beats read side by side.

### 2026-11-29, Water's casts

Four idea sheets (`prompts/2026-11-29-water/`): the spray with the burst, the Splash ring, Rain with Douse, wet bodies with puddles, each with a frame of the stand-ins and `earth-quake-1.jpg` as the style reference. All four came back in a few minutes, in the asked order; kept as `docs/reference/spell-concepts/water/water-*-1.jpg`.

- An earlier sheet (Earth's) as the style reference kept the camera, the court and the toon look consistent across elements, better than a frame of the game alone.
- Naming the palette and what to avoid in positive terms ("clear, fresh, heavy liquid: white foam, pale aqua, deeper teal") moved Water off the stand-ins' purple.

### 2026-11-29, dirt

Nine images for [the dirt dive](../../docs/explorations/2026-11-29-dirt.md), written by `prompts/2026-11-29-dirt/make.py`: five repaints of our own frames (fields, paths, road, beach, paving joints) with only the bare ground changed, a vocabulary sheet of nine grounds, and two tiles. Four at a time, all saved, about five minutes each.

- One shared paragraph naming the scales to paint ("broad soft swells... at about the size of a boot, lumps, clods, small stones each lit on their sunward side with a small dark shadow... a fine crumbly grain") gave every repaint the same three-scale earth, which became the build's recipe.
- The repaints moved things to make the ground work: the fields pulled apart with headlands between them, a cart track invented off the road. Read them as what the ground wants, then decide what the scene should change.
- "A seamless tiling texture ... evenly lit with no single strong feature that would show as a repeat" gave two tiles (trodden earth, turned soil) that tile with no visible seam; the soil came out redder than asked and is browned in the shader.

### 2026-11-30, steam

Two sheets for the Scalding spray (Fire + Water), phase 2 of the 3D spell effects: six spray ideas with a Fire-to-Water mix row, and a parts sheet with a four-panel storyboard. References: the water batch's stand-in frame and the approved Water concept sheet. Both ran together in about five minutes, both usable (`docs/reference/spell-concepts/steam/`).

- Saying how it must differ from a neighbour ("hot steam is buoyant... clearly different from cold frost mist, which sinks and is blue-white") gave warm whites with grey rolls, not a cold fog.
- A row of the same idea at three mixes ("using idea 2") kept one design and changed only density, droplets, heat and embers: a clean way to show what an extra element does.
- The parts sheet's puff life came back as eight frames that break up from the inside, like Fire's burn-out flipbook.
- Round 2, Steam's other casts (two sheets: ring and burst; cloud, self and a scalded body), with the approved spray sheet as the second reference: the steam kept the spray's look across both. Asking for the burst as "the same thing thrown forward once in a quarter-circle fan" gave bursts that pair with the rings.

### 2026-12-01, beams

Five sheets for beams carrying an element (phase 2 of the 3D spell effects, round `combo-3`), under the user's rule that the second element dominates: Fire, Cold, Water, Lightning and Steam on Arcane's beam. Each: three ideas, then the mix with idea 1 (more Arcane, even, all the extra). References: Life's stand-in frame, the extra element's approved sheet, and `arcane/crisp-beam-1.jpg` for the shape. Two at a time, about five minutes in all (`docs/reference/spell-concepts/beams/`).

- "The beam is Arcane's shape, but Fire dominates its look... not a pink Arcane beam with Fire added" gave real fire beams, Arcane left as a thin violet core in the mix row.
- With three references, two sheets lost our scene: Cold came back realistic on other paving, Water on other paving. The element's sheet (a ring for Cold, a spray for Water) pulls the scene toward itself; put the game frame last, or say "paint over the first image" as the Life batch did.
- Lightning's lavender beside Arcane's magenta makes the mix row barely change.

### 2026-12-04, Arcane rings

Five sheets for Arcane's nova carrying Fire, Cold, Water, Steam and Lightning, under the user's rule that the blend is fixed by the runes and charge raises only the element's intensity ([decision](../../docs/decisions/design/2026-12-04-arcane-carried-rings.md)). Top row three blends of the release (recoloured, Arcane's magenta circle with the element's ring, Codex's own), bottom row the charge (short hold, full hold, full release). References: lab frames of the Arcane charge, the Arcane release and the element's ring (`.reference/arcane-rings/`). All five in parallel, about eight minutes (`docs/reference/spell-concepts/arcane-rings/`).

- Codex's own idea came out the same on all five and was the strongest: Arcane's circle geometry (ring, spokes, glyph nodes) built of the element, with only small magenta diamonds at the nodes.
- Three of five kept our scene; Water and Steam drifted to another paving, camera and goblins (both lab frames show a wide ring that fills the frame). Same lesson as the beams.
- "The charge raises the intensity, never the mix" held: every bottom row grows the same blend.
- Round 2 (`*-2.txt`, after the user's notes: floor glyphs, centred, the burst an arc): a block spelling out both shapes ("the wizard stands exactly at the centre"; "a fan about a third of the circle wide, its point at the wizard") fixed the layout on all six. A lab frame of the real burst (`fx-sheet` recipe `arcane,arcane,arcane/weapon@4,0`) went in as a reference. Giving round 1's sheet as a reference with "take its look, NOT its layout" worked. Lightning still came out magenta: naming "never Arcane's magenta" next to an Arcane reference wasn't enough.
- Glyph textures (`prompts/2026-12-04-arcane-glyph-textures/`, originals `docs/reference/spell-concepts/arcane-rings/glyph-*.png`, the game's copies `game/content/generated/fx/glyph-*.jpg`): each element's chosen panel redrawn as a top-down circle glowing on pure black, for the game to lay on the floor. All six came back clean, centred and edge to edge on the first try, far richer than the procedural glyphs the user called "amateurish". Lightning came out blue-violet this time: the sheet alone as reference (no Arcane frames) plus "NOT the pink of the sheet" worked.

## From tools/CLAUDE.md

concept images from the Codex app's image model (the user's subscription). `gen.sh` runs one prompt file with reference images; `prompts/` logs each batch and what worked. Inspiration only: none of it ships.

### 2026-12-05, buildings

Five building concepts for [the modular-buildings thread](../../docs/threads/modular-buildings.md) (`prompts/2026-12-05-buildings/`; results in `docs/reference/buildings/`). Reference: the court's whole paint-over, for style only.

- Briefing a building as a list of rooms, "planned from the inside out, and each room shows on the outside", gave varied, believable architecture: every room asked for can be found on the outside.
- "Take only its style from it... The architecture in your picture should be new" kept the style and stopped it copying the reference's buildings.
- A 1.8 m wizard "at the main door so the size is clear" gave a usable scale figure in all five.
- All five runs in parallel painted their picture but failed to save it (the stalled file tool again); the pictures were in `~/.codex/generated_images/`, one session folder each.

### 2026-12-05, building pieces

The building kit's first piece pictures, for the workshops (`prompts/2026-12-05-building-pieces/make.py`; results in `docs/reference/buildings/pieces/`): a kit sheet (pieces above, the building assembled from them below) and seven single pieces as Meshy inputs (arcade bay, window bay, plain wall, door, workshop doors, bell turret, chimney). Reference: the workshops concept, then a finished piece. Two at a time, about five minutes each; none saved where asked, all collected by session id.

- "A slab of the building's outer wall, 2.4 metres wide, 4 metres tall and 0.6 metres thick, cut out of the building with perfectly straight, square edges on all four sides" gave clean, square-cut modules with the opening where asked.
- The kit sheet's assembled building added what the pieces don't cover: timber gable trusses, eaves, brass gutters and ridge, lamps, the skylight's frame. Read it as the list of trim the kit still needs.
- With a finished piece attached but not mentioned, two of four drifted to rougher, more saturated stone (`door-1`, `plain-1`). Saying "the second attached image is a finished piece of this same kit. Your piece must look cut from the same wall: exactly the same smooth, pale honey stone and block sizes, exactly the same moulded band along the top" fixed both on the next try. Tones still differ a little between pieces.
- An opening painted as black shadow is modelled as solid: Meshy filled the arcade's arch head with stone. "A real hole right through the slab... through it you see only the same plain light grey background" gave a see-through arch on the next try. Its thin piers then came back broken through the middle from Meshy's smart topology, and a tall plain slab (three tenths as wide as tall) came back as a hollow frame: cut such parts from a good model instead (`tools/kit/bay_parts.py`).
- `tex-slate`: "a square, seamless tiling texture of a slate roof seen straight on, flat, with no perspective: about twelve even horizontal courses", with the bell turret attached for its colour, tiled cleanly on the first try. `tex-honey` (the gables' stone, the window bay attached) tiled too but came back more orange than the bay; the game's copy is scaled to the mean of the bay model's own stone.
- Round two (tall-window bay, dormer, timber gable, gate arch, column, roof lantern): all six usable on the first try, two at a time. The see-through wording carried over to the gate arch, with "the piers either side are thick and solid, at least 0.8 metres wide" added after the arcade's piers broke in modelling.

