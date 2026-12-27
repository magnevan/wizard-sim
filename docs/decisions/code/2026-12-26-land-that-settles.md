---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# The weather's work on a land is baked to a file, and only drawn

**Decision.** `tools/wilds/settle.mjs` reads a compiled scene and works out what years of rain, feet, falling leaves and moss do to its ground. The outcome is a byte a cell for seven things (worn, long grass, the slope two ways, leaves, moss, damp) in `game/packages/client/public/settled/<scene>.bin`. The game reads it (`world/settled.ts`) into the ground map it already has; `?settled=0` leaves it out. A dealt land's file is written with it by `scripts/deal-lands.mjs` (`lands/<id>.bin`), and `settle.mjs --lands` makes it for any that lacks one: the publish runs that for the kept ones. How hard the weather works, by who built there, is in `tools/wilds/weathering.json`. The look it is for: [design record](../design/2026-12-26-land-that-settles.md).

**Why a file.** The work takes about 15 seconds for a whole road (45 to 60 for a wide land), and the user said places can be baked beforehand if the result draws fast. The ground's colour is drawn into the [ground cache](2026-12-03-ground-cache.md), so most of the added drawing is paid once a tile and not every frame. Beside the scene and not in it, the file is 1.5 MB for a road and 3 to 4 MB for a wide land, and a land without one draws as before. Its two extra bands lie beside the ground map's three, not under them: stacked, a wide land's map would be taller than the 8192 texels some graphics cards take.

**Drawn only.** The floor a wizard stands on stays level. The rise and fall is a tilt of the light on the meadow, dark in the hollows and pale on the crowns. Heights that the sim knew would have to agree on every machine, and the kit's pieces all stand on level floors.

**What stands there takes the ground's colour.** The lowest half unit of every opaque piece reads the ground cache under it and fades into it along a ragged line (`SETTLED_FEET`, put in by `cloudify`). No new meshes and no draw calls; one more texture in those shaders, and only in materials first built in a land that has settled (they keep it, idle, if the page goes on to another room; one first built elsewhere goes without in a settled land until the page is loaded anew). On the user's laptop a first version cost at most 0.8 ms a frame.

**What gives way to it.** With the switch on, the even bare ring at a prop's foot, the leaves in a ring under a tree and the worn earth round a house (`homeYards`) are weakened or left out, or the same ground would be worn twice. So are the painted bare patches, molehills, dry spots and packed path middles, the grass between a road's ruts, and most of the ruts' dark: the user saw the two kinds of wear lie over each other. (Ruts and the grass between them came back on open country, drawn to belong with the rest: [yards](2026-12-27-yards-in-the-ground-map.md).)

**A step seen from above.** Where a meadow steps down away from the camera, the bank is hidden and the brim cuts a ruled line across what lies below. `marginGrass` sets rank grass on such brims in uneven clumps, in every country land, settled or not. On the mountain pass most of these brims stood bare until 2026-12-27, because the turf has slipped off them there and the pass thins its grass: the player saw flat ground and bumped into a step of 1.5 m. Such brims now keep their grass, with short gaps only, and no snow is banked against the hidden foot, which showed as a thin white line on the brim.

**Limits.** Of the prepared roads only `trip` is baked, so trip2 to trip6 look as before. The file belongs to one compiled scene: after a change to the scene, run the script again. If the ground's size no longer matches, the game says so in the console and draws the land as before; if only things have moved on it, nothing notices.
