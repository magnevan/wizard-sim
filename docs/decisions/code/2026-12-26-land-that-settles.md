---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# The weather's work on a land is baked to a file, and only drawn

**Decision.** `tools/wilds/settle.mjs` reads a compiled scene and works out what years of rain, feet, falling leaves and moss do to its ground. The outcome is a byte a cell for seven things (worn, long grass, the slope two ways, leaves, moss, damp) in `game/packages/client/public/settled/<scene>.bin`. With `?settled=1` the game reads it (`world/settled.ts`) into the ground map it already has. How hard the weather works, by who built there, is in `tools/wilds/weathering.json`. The look it is for: [design record](../design/2026-12-26-land-that-settles.md).

**Why a file.** The work takes about 15 seconds for a whole road, and the user said places can be baked beforehand if the result draws fast. The ground's colour is drawn into the [ground cache](2026-12-03-ground-cache.md), so most of the added drawing is paid once a tile and not every frame. Beside the scene and not in it, the file loads only when the switch is on.

**Drawn only.** The floor a wizard stands on stays level. The rise and fall is a tilt of the light on the meadow, dark in the hollows and pale on the crowns. Heights that the sim knew would have to agree on every machine, and the kit's pieces all stand on level floors.

**What stands there takes the ground's colour.** The lowest half unit of every opaque piece reads the ground cache under it and fades into it along a ragged line (`SETTLED_FEET`, put in by `cloudify`). No new meshes and no draw calls; one more texture in those shaders, and only in pages with the switch on.

**What gives way to it.** With the switch on, the even bare ring at a prop's foot, the leaves in a ring under a tree and the worn earth round a house (`homeYards`) are weakened or left out, or the same ground would be worn twice.

**Limits.** Only `trip` is baked. The file belongs to one compiled scene: after a change to the scene, run the script again. If the ground's size no longer matches, the game says so in the console and draws the land as before; if only things have moved on it, nothing notices.
