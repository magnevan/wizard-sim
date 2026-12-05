# Modular buildings on the kit

Status: active 2026-12-05; direction agreed, step 1 (massing, grey boxes) first slice built on branch `worktree-modular-buildings-plan` (not merged); next: the rest of step 1, then the art test before the Meshy credits expire on 2026-12-16 · Last touched: 2026-12-05
Record: [the plan](../explorations/2026-12-05-modular-buildings.md) · [design record](../decisions/design/2026-12-05-buildings-are-painted-masses.md) · [code record](../decisions/code/2026-12-05-building-bays-and-roofs.md) · scenes `tools/kit/scenes/patch-buildings.scene.json` and `court-b.scene.json` · [the kit](../../tools/kit/README.md) · [the courtyard thread](kit-courtyard.md) (where the set-piece buildings came from)

## Where it stands

The user agreed on 2026-12-05 that buildings become painted masses at real size, like building in The Sims: paint a footprint, set doors, windows and the roof, and the rest fills in by rule. Set pieces stay for one-offs. Interiors are out of scope. The library and workshops become masses. The north side of the courtyard is to be redesigned: the court is the academy's southern outcrop, and the academy runs on north, off the map. Open: wall art A (whole made bays) or B (painted wall, made features), until the art test.

Step 1, first slice, no credits: a level with `"kind": "building"` compiles into square corners, bays of 2 or 3 cells, pilasters at bay lines, door or window per bay and a roof mesh (hip, gable on a rectangle, or flat), drawn as labelled grey boxes. Storeys come from the eaves height `h` in 4 m storeys. Two scenes: `patch-buildings` (a gabled hall, an L-shaped range, a lodge with a diagonal front, a wing over a drop) and `court-b` (the courtyard with the old hall and gate towers taken out and three masses on the north side: the great hall's west range 27.6 x 12 m and east range 19.2 x 12 m, three storeys, either side of the north road, and two-storey west lodgings 14.4 x 9.6 m). `court-b` is a first massing to react to, not a design; no gateway joins its two ranges yet. The original `court` scene is unchanged.

To look: in `game/`, `npm run dev`, then `http://localhost:5187/kit3d.html?layout=court-b&x=95&y=34&view=90` or `?layout=patch-buildings&x=42&y=22&view=90`, or open the scene in the editor (`editor.html?scene=court-b`).

## The concept challenge (the user, 2026-12-05)

On the first grey boxes: "a reasonable first step", but "if we took something like this and just textured it, it would be very visually uninteresting. The roof line is very simple, the windows are repetitive". "To be usable, these tools need to allow for enough diversity to create interesting buildings, and agents need to be challenged to build interesting buildings." Their idea: have Codex paint concept art with "enough creative freedom such that it will generate interesting/realistic architecture, and then use that as a challenge to improve the tools such that we can roughly re-create it". The failure to avoid: "giving it grey boxes that it just painted over".

So the tool's features are now driven by concepts, in a loop:

1. **Concepts from a written brief, never a grey box.** What the building is for, its rooms, its real size, the camera, and an approved picture for style only. Prompts: `tools/concept-gen/prompts/2026-12-05-buildings/`.
2. **Take each picture apart** into its architectural moves (a projecting block, wings of different heights, cross gables, a stair turret, an arcade, tall windows, dormers, chimneys) and tally them across the pictures. The commonest moves the tool can't say are the backlog, in that order.
3. **Rebuild each concept with the tool**, render it at the same angle, and compare side by side. The gaps are the next features.
4. **Enough is a blind match:** a fresh agent given the grey-box rebuilds and the concepts shuffled can pair them.

Two rules for whoever designs a building, agent or person (agreed by the user, 2026-12-05): design from the inside out (the brief is a list of rooms, and each room shows on the outside), and judge at two scales (the ground storey at play height, the roofline in wide views). The user's caveat on the second: the play area matters most, but no tunnel vision, "it may be harder to just create realistic first floors without envisioning the full building". So a building is always designed whole; play height is where it is judged hardest, never the only thing designed. Agents make three takes that share no footprint or silhouette.

### Round 1 (2026-12-05)

Five concepts in `docs/reference/buildings/` (originals in `.reference/buildings-2026-12-05/`): [the great hall](../reference/buildings/concept-hall.jpg), [the academy's front](../reference/buildings/concept-range.jpg), [the library](../reference/buildings/concept-library.jpg), [the lodgings](../reference/buildings/concept-lodgings.jpg), [the workshops](../reference/buildings/concept-workshops.jpg). All five came out as believable buildings and differ from each other; briefing by rooms worked (every room asked for shows on the outside).

The moves they use, by how many of the five use each, and what the tool has today:

| Move | In | The tool today |
|---|---|---|
| One building made of parts of different heights and depths (a gatehouse, a hall, a kitchen wing; end blocks stepping forward) | 5 | Parts can be painted side by side, but each is its own building: storeys are counted from the neighbour's roof, and walls are drawn between them |
| A roof per part that meets its neighbours: a lower roof leaning on a taller wall, cross gables, a pyramid or cone on a tower, a lean-to over a porch or cloister | 5 | Hip or one gable, each sloping away from every wall, taller neighbours included |
| Roof furniture: dormers, chimneys, finials and ridge cresting, a bell cote or lantern | 5 | None |
| Storeys of different kinds: a tall room (windows two storeys high, buttresses between), an open arcade at the ground, low storeys (the book stacks), attics | 4 | Every storey is 4 m with one window |
| Towers and bays that aren't square: a round or eight-sided stair turret, a bay window, an oriel | 4 | Square only (an eight-sided footprint can be painted with chamfers, untested) |
| Doors with a porch, a gablet or steps | 4 | A dark opening |
| A gateway through a part | 2 | None (next on the old list) |
| What only art can do: tracery, banners, lanterns, a change of material (the workshops' timber gables) | 5 | For the art test |

The first rebuild, with the tool as it stands: [the hall concept over its rebuild](../reference/buildings/rebuild-hall-r0.jpg) (scene `concept-hall`). The parts are recognisable (gatehouse, turret, hall, porch, kitchens), which says painting parts is the right base. What's wrong is the table's top rows: the turret's door runs its whole height and the upper parts have windows only at the top (storeys counted from the neighbour's roof), every roof slopes away from the taller wall beside it, the hall is a row of small windows, and there is no arch.

### The first blind match (2026-12-05)

A fresh Sonnet agent, given the five grey-box renders under the names A to E and the five concepts, paired all five correctly: hall, library and lodgings at confidence 5 of 5, workshops 4, the academy's front 3 ("mostly by elimination"). So the tool can now say enough to tell these buildings apart; it cannot yet say what makes the weakest two themselves. What it named as missing in shape, most repeated first: a real open archway you can see and walk through (hall, front); depth in arcades, buttresses and porticos (hall, lodgings, library); an overhanging oriel (lodgings); things standing on roofs (a lantern, a bell cote, bigger dormers, a skylight); stepped gables and turret caps other than a plain cone; a second row of roofs behind the front (front). Least convincing as a building: the workshops ("a plain two-storey school block").

## Next

The concept challenge above decides the order.
- [ ] Roof joins still wrong: a lower roof is not cut round a turret standing in it; a hip part beside a gable of the same height meets it at a seam.
- [ ] Windows sit a little off centre in their bays in the grey box (the user, 2026-12-05: "not a big issue at this stage").

Then, as the tally orders them:
- [ ] Walking through a gateway: the walk grid from `building.passage`, replacing `PASSAGES` in `tools/kit/room.py` (the gateway itself is drawn, see Done).
- [ ] Towers as stacked sections on a building's corner.
- [ ] A building tool in the map editor: paint a footprint, storeys buttons that set `h`, the roof kind.
- [ ] The joining checks: `facade-hides-play`, `building-size`, a door needs walkable ground.
- [ ] The library and workshops as masses, with chamfered fronts toward the armillary.
- [ ] A real redesign of the north side: three plans, per [making a place](../campaign/making-a-place.md), on the brief that the academy runs on north off the map.
- [ ] Step 2, the art test: a Codex sheet, the user's OK on the picture, 30 to 60 Meshy credits, before the credits expire on 2026-12-16. The same small building built as A and as B.

## Done

- 2026-12-05: the user's verdict on the made buildings: "tons of texture issues", "the roof ends rather than overhang", and that I was overestimating progress by a huge margin. A fresh-eyes critique (a subagent given only the paintings and the renders) scored the finish 1.5 to 2.5 out of 10 and listed 22 defects. First two fixed: walls are now [painted cards](../decisions/code/2026-12-05-bay-cards.md) cut from the piece pictures instead of Meshy slabs, and roofs overhang with an edge board (`rebuild-*-r7.jpg`). Open from that list, worst first: no cornice, gutter, ridge or hip trim; white placeholders (hall's high windows, range tower, strips); placeholder finials; dark dead windows where the paintings glow; one window design everywhere; tall windows too narrow and plain; dormers too small; flat stone gables; thin arcades without depth; no plinth; flat lighting; colours off (mustard against pink-honey, navy against violet-grey); cobbles too big. **Judge every round from close-ups and a fresh-eyes critique, not from the wide sheet.**
- 2026-12-05, round 8 (pictures `docs/reference/buildings/rebuild-*-r8.jpg`): a second fresh-eyes critique scored the finish 3 to 4 out of 10 (hall 3, library 3, lodgings 3, workshops 4, range 3). Done this round: no white or code-drawn windows left on a carded building (a wall above a lower part gets cards for what shows), lit glass (`bay-<name>-glow.png`), a wider hall window and a lancet pair from Codex, cards toned to the plain card, a plinth, a thin gutter, lead caps on ridges and hips, brass finials, bigger and fewer dormers (every other bay), corbels under a hanging part, a door that keeps its height in a tall storey, no rock skirt inside a building. Still open, worst first: scraps and stepped fringes where a lean-to or porch roof meets a wall, and no flashing there; slate courses running up the slope on some roofs; roofs too tall against their walls; flat untextured stone where no card lies (buttresses, gables, wall behind a porch); the workshops' glazed gallery and skylight, the library's lantern and pediment, the range tower's crown; empty arcades; no parapets, quoins or cresting; dormer faces blank; chimneys thin; lighting flat with no eave shadow; made models paler than the walls.
- 2026-12-05, round 9 (pictures `rebuild-*-r9.jpg`): the user's steer is Codex paintings as textures or cards before any model, with parallax where depth matters, and an Opus critic each round. Done with no credits: a `gallery` storey kind (oak-framed card with cut-out panes, a painted room set back behind: `bay-gallery.png`, `gallery-room.png`) on the workshops; a glowing glass texture on skylights (`skylight.png`); a painted back wall in arcades (`arcade-back.png`); bare stone textured in level courses; cards' stone evened out; roofs meet walls cleanly (no overhang into a taller part, slivers take their slope's slate).

- 2026-12-05: six more made pieces (90 credits, the user's OK; all six usable as delivered), on all five buildings (`rebuild-*-r6.jpg`): `bay-tall` (an 8 m tall-window bay for `tall` storeys of 6 to 15 m), `dormer`, `truss` (timber gable ends, a part's `gables: timber`), `gatearch` (an open gateway, standing for every storey up to the first that clears the opening), `column` (colonnades) and `lantern` (the `lantern` crown). Still grey: the hall's high arcade windows, the range's tower, spires and finials, the skylight's frame, big dormers' cheeks where they meet the roof.

- 2026-12-05: the seven parts on all five buildings (`rebuild-*-r5.jpg`), gables in a Codex stone texture re-toned to the bays (`honey`), `low` storeys and room storeys up to 6.5 m on the window bay. Six more piece pictures wait for the user's OK ([strip](../reference/buildings/pieces/all-pieces-2.jpg)): tall-window bay, dormer, timber gable, gate arch, column, roof lantern.

- 2026-12-05: the workshops stand in made parts ([beside the concept](../reference/buildings/side-workshops-r5.jpg)). Five more Meshy models (75 credits, the user's OK): door, workshop doors and chimney came back good; the plain wall came back as a hollow frame and the arcade with broken piers. Both are made from the good models (`tools/kit/bay_parts.py`): `bay-strip`, 1 u of plain wall cut from the window bay, and `bay-arcade-top`, the arcade from its imposts up, standing on strips. The renderer builds each storey from these (`madeStorey` in `kit-render.ts`): an opening piece centred in its bay, strips at its sides, stretched to the storey's height. Roofs carry a Codex slate texture. Still a flat tone: gables, pilasters, string courses. Still grey: `tall`, `low` outside 3 to 5.5 m, colonnades, dormers, finials, the skylight's frame.

- 2026-12-05: first made pieces (Meshy, 45 credits, the user's OK): `bay-window` and `bellcote` fitted (`fit.py`, piece `bay`: two cells wide, one 4 m storey) and drawn by the renderer wherever a two-cell `room` storey stands; sources in `game/content/generated/meshy/kit-src/buildings/`. The arcade bay came back with its arch head filled (the picture's black opening read as stone); its picture is redone see-through and waits for an OK to model again. Still grey: three-cell bays, corner piers, plain walls, gables, roofs.

- 2026-12-05: art goes on as kit pieces (the user: "of course kit"): one storey of one bay per piece, assembled by the compiler. First piece pictures for the workshops from Codex: [the kit sheet](../reference/buildings/pieces/sheet.jpg) and [seven pieces](../reference/buildings/pieces/all-pieces.jpg). Meshy waits for the user's OK on them.

- 2026-12-05: second blind match, 5 of 5 again (confidence 5, 5, 5, 5, 4; massing 4 of 5 on four, 3 on the academy's front). From it: gateways drawn open with a shaded tunnel, ground arcades and colonnades drawn hollow, rounder arches, proportions fixed in three scenes. Left over from it: a gabled portico front, conical turret caps, a walk under an arcade the player can enter.
- 2026-12-05: from the first blind match: `roof: lean`, the `colonnade` storey, a hanging part (`from`, the oriel), dormers per side and `dormer: big`, `crown` (lantern, bell cote, spire), `skylight`; the workshops and the academy's front redone by hand. All five, round 4: [hall](../reference/buildings/rebuild-hall-r4.jpg), [library](../reference/buildings/rebuild-library-r4.jpg), [lodgings](../reference/buildings/rebuild-lodgings-r4.jpg), [workshops](../reference/buildings/rebuild-workshops-r4.jpg), [the academy's front](../reference/buildings/rebuild-range-r4.jpg).
- 2026-12-05: a gateway you can see through (two facing gate bays, a passage between them): [the hall, fourth rebuild](../reference/buildings/rebuild-hall-r3.jpg).
- 2026-12-05: all five concepts rebuilt: [library](../reference/buildings/rebuild-library-r2.jpg), [lodgings](../reference/buildings/rebuild-lodgings-r2.jpg), [workshops](../reference/buildings/rebuild-workshops-r2.jpg), [the academy's front](../reference/buildings/rebuild-range-r2.jpg) (the first pass of all four by a Sonnet subagent, whose gap list drove this step; library and lodgings then redone by hand). From their gaps: gables that join (valleys, capped lean-tos, cross gables), finials on gable ends, eight-sided parts (`corners: cut`).
- 2026-12-05: storey kinds (`room`, `low`, `tall` with buttresses, `arcade`), a gate arch (drawn only), and roof furniture by rule (dormers, chimneys, finials). [The hall concept over its third rebuild](../reference/buildings/rebuild-hall-r2.jpg).
- 2026-12-05: a building of several parts ([record](../decisions/code/2026-12-05-building-parts.md)): storeys from the real ground, inner walls that show only above the lower part's roof, roofs that run into a taller wall, gables with a ridge direction, lean-tos. [The hall concept over its second rebuild](../reference/buildings/rebuild-hall-r1.jpg).
- 2026-12-05: step 1, first slice: `kind: building` in the scene format, bays, storeys, square corners, roof meshes, grey-box drawing, and the scenes `patch-buildings` and `court-b`; pictures in [the plan](../explorations/2026-12-05-modular-buildings.md#step-1-first-slice).
- 2026-12-05: the plan, and the user's answers to its questions (design record above).
