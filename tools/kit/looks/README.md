# Looks: how a people builds

One JSON file per look. Any building in `tools/kit/buildings/` can wear any look, and a look never changes where walls stand. The fields are described in `game/packages/client/src/world/building/looks.ts`; `dress.ts` beside it lays the pieces. [Why](../../../docs/decisions/code/2026-12-26-building-looks.md)

| Look | Walls | Roof |
|---|---|---|
| `old-wood` | whole logs on a stone foot, round lit windows | mossy split shingles |
| `chalk-hills` | cream rubble with flints | a nearly level slab of turf under roped stones; a mound on `village-roundhouse` |
| `road-village` | dark timber frame, cream plaster, fieldstone foot | golden thatch |
| `lake-village` | `road-village` after forty years at the bottom of a lake: greener thatch, darker timber | |
| `lake-church` | warm dressed stone | red tiles |
| `dark-town` | dark logs on a high stone foot, shutters closed, leaves carved in the gable | steep cold blue-grey shingles |
| `mountain-pass` | rough grey rock, honey-brown timber, small lit windows | heavy slabs of the same stone, snow lying in patches |
| `mountain-pass-turf` | the same | turf under roped stones, snow in patches; deal it to about one house in three, so a snowy village keeps some green |

## Use one

In the map editor, choose it from the **Style** menu of a placed building, or in the Prop tool's bar before placing one. In a scene file: `{ "kind": "building", "building": "village-farmhouse", "at": [x, y], "front": "S", "look": "old-wood" }`. The shapes made for this are `village-hut`, `village-farmhouse`, `village-barn`, `village-inn` and `village-townhouse`; `village-tallhouse` for the dark town's streets, `village-roundhouse` for the chalk hills, and, for any village, `village-croft` (a farmhouse with a lean-to), `village-porch` (a house with a gabled porch on posts over its door, firewood under it), `village-hut-porch` (as narrow as the hut, a low porch across its whole front), `village-corner` (two wings at a right angle), `village-tower` (small, with a pointed roof), `village-shed`, `village-smithy` and `village-woodshed` (open sides).

**Open sides:** an arcade no thicker than 0.45 m is drawn in a look as timber posts with a plate and braces, and a wizard walks in between them. A side of 1.5 m or less (with 0.3 m piers and walls) stays a wall. **Pointed roofs:** a hipped roof of 55 degrees or more keeps its own pitch in every look.

**A barn you can go into:** `ox-barn` is hollow, 7.8 m square, with a doorway 4 m wide and high in one gable (at `turn` 0 the front is its north side; `furrow.scene.json` places it with `turn` 180) and its two door leaves folded back. Copy its placement and the `door-0` marker from there. A hollow building with a thick arcade gets a dark floor in every look. [Why](../../../docs/decisions/code/2026-12-29-dark-inside-an-open-barn.md)

**On the generated roads** (`tools/wilds/places.mjs`): `put('house.<shape>', …, { look })`; the room a house needs is read from its building file. A building file can also carry a `look` of its own; the placement's wins.

**At a house's foot** (`yard` in a look): how often firewood is stacked and boards lean on a wall, how often stones lie at its corners and along it, and the colours of moss and mushrooms (leave either out for none). The worn earth round every house and before its door is the ground's, and the same in every look (`kit-ground.ts` `homeYards`). [Why](../../../docs/decisions/code/2026-12-26-a-houses-foot.md)

**Snow** (`snow` in a look's roof, on shingles, slabs or turf, but not on straw or a round mound of turf): how deep it lies, how much of the roof it covers, how far it has slid up from the eaves, and icicles. On shingles and slabs it always stays along the ridges, hangs over an edge or is gone from it, and thaws round a chimney. `snow` in `yard` puts it on the stones at the walls. The ground's own snow is the land's. [Why](../../../docs/decisions/code/2026-12-26-snow-on-roofs.md)

## Add one

1. Start from the region's painting. From the game's camera the roof is most of what shows, so settle its shape and colour first.
2. Copy the nearest look, rename it (file name and `name` alike) and change the numbers. Colours are written as they should be seen in daylight.
3. Look at it on at least a hut and a town house, from the game's camera, with a dev server on port 5187 (from `game/packages/client`: `npx vite --port 5187 --strictPort`):
   `node scripts/building-shot.mjs out.png --building village-hut --look <name> --clay 0 --tex 1 --cam game`
   In the editor: `editor.html?building=village-hut&look=<name>`, or its **Style** menu.
4. Only a wall or roof laid in a way no look has yet (stilts, hides, reeds) needs code: a new `kind` in `looks.ts` and a function in `dress.ts`.
5. Show pictures beside a wizard before using it widely.
