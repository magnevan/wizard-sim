# Procedural buildings in the map editor

Status: step 1 (roughing) done and refined by the user, with wall handles, multi-select, alignment guides and groups added on the user's requests; step 2 first pass built 2026-12-06: courses, pilasters, buttresses and the moulding editor; reuse added 2026-12-06 (a shared moulding library, stonework styles) and the panel redone with icons and sections; roofs lean on taller neighbours, courses repeat and choose walls, piers by count and stop under the roof, handles for courses and piers 2026-12-06; hover and click picking of courses and piers, buttress stages and corner options 2026-12-07; stairs for a landing, brackets (courses in blocks) and a roof that sits on the cornice, ridge capping, finials and dormers 2026-12-07; pinnacles on piers 2026-12-07; copy and paste of features 2026-12-07; windows and doors first pass 2026-12-07; courses stop against openings, openings leave out piers and can be spread in each bay 2026-12-07; tracery, a lit room behind the glass and a course as a window's sill 2026-12-07; a porch on columns, window panels and pilaster strips 2026-12-07; a raking cornice and a gable emblem, and buildings placed in scenes by name 2026-12-07; surfaces (painted tiles with derived normal and height maps, parallax) 2026-12-07; limestone walls and an evening light 2026-12-07; dressed-stone trim, gilt metal, a paved ground and a retuned evening light 2026-12-07 (about halfway to the concept); then a lower evening fill, crisp fitted shadows, chunkier mouldings on the stone demo, uneven leaded glazing with a room behind it, broad tone patches and dressed low blocks 2026-12-07. then a run of looks 2026-12-08 (relief maps for slate and ornament, stonework joints drawn by the shader with rounded shoulders and laid face by face, friezes, a glazed lantern, window surrounds, dormers dressed as stone pediments with round-headed windows, a selected feature's own handles); rounded corners at quoin size and a shaded foot (the stone darkening toward the ground, a warm footprint shade on the ground) 2026-12-09; buildings in the game 2026-12-10 (placed buildings compiled into scenes, solid in the sim, porch landings walked up; a test scene, the buildings yard, with stone-demo). Open arcades on piers and gate passages through a range, walked through in the game, 2026-12-15 (the start court's south side is now a cloister walk under a lean-to, with a gatehouse to the garth, and the garth has a walk on its lowered south range; the north road's lodge is one storey). Silhouette features 2026-12-15 (towers and turrets with spires and belfries, chimneys, cross gables and pavilions, a raised stretch of ridge, an entrance porch, all grown from a volume's footprint; demo `academy-hall-rich`, worn by the north road hall in the opening); buildings across terrace levels 2026-12-15 (they stand on their main terrace with footings down to lower ground); footprints that bend inward drawn as overlapping wings 2026-12-15 (demo `wings-demo`). Range pieces 2026-12-16: one building file stood many times, each placement with its own length, storeys and roof (range-academy twice in the buildings yard). The user's direction: looks and the editor come first · Last touched: 2026-12-16
Record: [design decision](../decisions/design/2026-12-06-procedural-buildings.md) · [code decision](../decisions/code/2026-12-06-building-volumes.md) · [stonework](../decisions/code/2026-12-06-building-stonework.md) · [roof extras](../decisions/code/2026-12-07-building-roof-extras.md) · [openings](../decisions/code/2026-12-07-building-openings.md) · [columns](../decisions/code/2026-12-07-building-columns.md) · [placement](../decisions/code/2026-12-07-building-placement.md) · [surfaces](../decisions/code/2026-12-07-building-surfaces.md) · [glazing](../decisions/code/2026-12-07-building-glazing.md) · [corners and the foot](../decisions/code/2026-12-09-building-contact-shade.md) · [in the game](../decisions/code/2026-12-10-buildings-in-the-game.md) · [solid, steps walked up](../decisions/design/2026-12-10-buildings-solid-walk-up-steps.md) · [arcades and passages](../decisions/code/2026-12-15-building-arcades.md) · [silhouette features](../decisions/code/2026-12-15-building-silhouette-features.md) · [across terraces](../decisions/code/2026-12-15-buildings-across-terraces.md) · [wings](../decisions/code/2026-12-15-building-wings.md) · [range pieces](../decisions/code/2026-12-15-building-range-pieces.md) · [the editor's README](../../tools/map-editor/README.md#buildings) · the target: `tools/kit/buildings/library.concept.jpg` · part of [the map editor](map-editor.md)

## Where it stands

The user wants buildings made procedurally from building blocks inside the map editor, hands-on, piece by piece, re-creating one concept picture (a library). An earlier agent-driven attempt (the unmerged branch `worktree-modular-buildings-plan`) converged slowly and looked flat next to its concept pictures. This line starts fresh from main and supersedes it; only its concept pictures and its roof idea may be borrowed.

Built: the building mode (`editor.html?building=library`). Volumes with a base, a top and a roof (flat, hip, gable, shed), drawn as clay with ambient occlusion, beside the concept picture; the building saved as `tools/kit/buildings/<name>.building.json`. See the editor's README for tools and keys.

## The plan, in order

1. **Rough the shape** with volumes and plain roofs, judged in clay. Built.
2. **One golden bay** taken to finished quality before going wide: one wall bay, plinth to cornice, one window.
3. **Bottom-up across the building:**
   - foundation: plinth, entrance landing and stairs, buttresses, pilasters;
   - horizontal stonework: a square stringcourse, a weathered sill course, panels under the bay windows (built 2026-12-07);
   - pilaster strips (built 2026-12-07);
   - roofline: modillions under a cornice, and the bay's own roofline;
   - roofs: A roofs both ways, the faceted bay roof, a cross gable, gable dormers, finials, ridge capping, cresting, chimney stacks;
   - windows: recessed, drip moulding with a keystone, tracery, see-through with a lit room set back;
   - doors, then the pediment and columns (built 2026-12-07);
   - wall extras (sigils, lights) last.
4. **Prefabs.** Started 2026-12-07: buildings are placed in scenes by reference ([record](../decisions/code/2026-12-07-building-placement.md)); in the game since 2026-12-10, solid, with compile checks. Named style slots, so materials and mouldings swap for the whole building, are still open.

Three shared mechanisms are planned: profiles swept along paths (plinth, courses, cornice, hood mouldings, door surrounds, raking cornice); pilasters and buttresses as jogs in that path, with a per-course rule (wrap, stop against, pass behind); and openings as assemblies. Sculpted ornaments (capitals, finials, the gold book, modillions) are made models placed at procedural anchors.

Known causes of flatness, to design against: too few depth planes, unbevelled edges, no ambient occlusion, material without continuous coursing.

## Next

- [ ] Looks and the editor before the game port (the user's direction, 2026-12-07).
- [ ] Interiors other than a library, and per-window variation.
- [x] Styles beyond the academy: a look per people, worn by any building ([how](../../tools/kit/looks/README.md)), with seven village shapes (2026-12-26; [record](../decisions/code/2026-12-26-building-looks.md)).
- [x] The roads' houses stand in looks, in place of the Meshy ones, with six more shapes: open sheds on posts, a lean-to, a pointed tower, two roofs at a right angle (2026-12-26; [record](../decisions/code/2026-12-26-own-houses-on-the-roads.md)).
- [x] Two looks for the mountain pass: stone slabs or turf, with snow on the roofs (2026-12-26; [record](../decisions/code/2026-12-26-snow-on-roofs.md)).
- [ ] Take out the six Meshy village houses (models, `kit.json`, `big_models.json`, `fit_wilds.py`, the pattern in `land-map.ts`) once `land7c533666`, `landc5494e2a` and `lande571184c` are no longer kept.
- [x] Houses that grow out of the ground: firewood, stones, moss and mushrooms at their foot, worn earth round them (2026-12-26; [record](../decisions/code/2026-12-26-a-houses-foot.md)).
- [ ] Chalk hills houses on a road, once there is a chalk land. Deal `village-porch` on the generated roads (`trip-scene.mjs`). Not worth making for now: arched doors, since the eaves hide most of a door from the game's camera.
- [ ] Named style slots within the academy's own stone (stone, slate, trim, glass per building or placement).
- [ ] Evening light for scenes (building mode's light is its own).
- [x] The game port: placed buildings compiled into scenes, solid in the room, landings walked up, the surfaces in the game build; the buildings yard (2026-12-10; [record](../decisions/code/2026-12-10-buildings-in-the-game.md)).
- [ ] Buildings into the real places (the court, the infirmary), and doorways that open. Started 2026-12-15: the opening's start cloister and the north road's academy halls ([record](../decisions/code/2026-12-15-opening-ranges-as-kit-buildings.md)).
- [x] Open arcades (arches on piers, hollow, walked through) and gate passages through a range (2026-12-15; [record](../decisions/code/2026-12-15-building-arcades.md)).
- [x] Range pieces: one file placed many times, each with its own length, storeys and roof (2026-12-15; [record](../decisions/code/2026-12-15-building-range-pieces.md)).
- [ ] Range pieces: edit a file's `range` in building mode; rebuild the start cloister from range pieces.
- [ ] Arcades: pilasters standing on the arcade's piers, vaulted bays inside the walk, a pierced arcade (a passage through a hollow volume).
- [ ] Recompile a scene when a building it stands changes (now by hand: `compile.py <scene> --room`, then `content:build`).
- [x] Glazing: leaded panes of uneven glass with a room behind (2026-12-07; [record](../decisions/code/2026-12-07-building-glazing.md)).
- [x] Crisp shadows from sills, hoods and courses: a fitted shadow box, a tight blur, hoods 0.11 m out (2026-12-07).
- [x] Chunkier mouldings on the stone demo (2026-12-07).
- [x] Low flat blocks wear dressed stone (2026-12-07).
- [x] Broad patches of tone in the stone (2026-12-07).
- [ ] The user tries stonework on the library.
- [x] Openings: windows and doors as assemblies (2026-12-07, first pass).
- [ ] More tracery patterns (quatrefoils and others).
- [x] A porch on columns with a pediment (2026-12-07).
- [x] Panels under the bay windows (2026-12-07).
- [x] Stairs for the landing (2026-12-07).
- [x] Bevels on wall and pier edges: the shader's corner rounding at 7 cm on walls, 10 cm on dressed stone (2026-12-09; [record](../decisions/code/2026-12-09-building-contact-shade.md)). Silhouettes stay square; real bevelled geometry was rejected.
- [ ] Materials with continuous coursing.
- [x] Surfaces: painted tiles with normal and height maps derived from them, drawn with parallax over per-face metre UVs (2026-12-07; [record](../decisions/code/2026-12-07-building-surfaces.md)).
- [ ] Surfaces per building: named style slots choose the stone, slate and trim.
- [x] A paler stone closer to the concept: the `limestone` tile plus the evening light (2026-12-07).
- [x] A painted pale trim tile: `dressed-stone` (2026-12-07).
- [x] Gold surfaces: a gilt material on capping, finials, emblems and window frames (2026-12-07; not painted).
- [ ] Per-block tone variation in the stone (only broad patches so far).
- [x] Window interiors: darker amber with glow spots (the glazing room, 2026-12-07).
- [ ] Thinner gold lines.
- [x] Contact shade at the bases: the stone darkens over its lowest 1.4 m, and a warm footprint shade lies on the ground to 2 m out (2026-12-09). The user to judge its strength from the game's camera.
- [x] The cornice meeting the roof (2026-12-07: the roof sits on it).
- [x] Pinnacles on piers (2026-12-07).
- [x] Chimney stacks (2026-12-15, a silhouette feature). Cresting still open.
- [x] Towers and turrets with spires, cross gables, a raised ridge, an entrance porch: silhouette features that grow into volumes (2026-12-15; [record](../decisions/code/2026-12-15-building-silhouette-features.md)).
- [x] Buildings across terrace levels: the main terrace by area, footings under volumes over lower ground (2026-12-15; [record](../decisions/code/2026-12-15-buildings-across-terraces.md)).
- [x] Footprints that bend inward at right angles (L, T, U, notched ranges) drawn as overlapping wings (2026-12-15; [record](../decisions/code/2026-12-15-building-wings.md)). Other angles still split by hand.
- [ ] Adopt the features on the placed halls (academy-hall, academy-lodge, start-cloister) and recompile the opening.
- [ ] Drag handles for silhouette features (now numbers in the Roof tab's Silhouette section).
- [ ] Dragging piers sideways.
- [ ] Placed buildings: footprint and walls into compile.py and room.py (collision, walkability, checks).

The Meshy credits expiring 2026-12-16 are the user's to handle.
