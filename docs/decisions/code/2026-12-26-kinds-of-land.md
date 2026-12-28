---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A kind of land is a name in the scene, read in four places

**Decision.** `tools/wilds/lands.mjs` says what stands in a kind of land and who builds there, and deals one to a land's id; the scene carries its name (`land`). The client draws by that name: the ground in `world/land-look.ts`, the daylight in `world/hours.ts`. How it settles is its entry in `tools/wilds/weathering.json`. The sim doesn't know about lands.

**Why this way.**
- **Dressing comes last.** The road is laid as for the wood and `dressLand` then swaps the pieces. A seed keeps its road, stops and fights in every land, so a land can't break the generator, and two lands can be compared on one road (`LAND=chalk`, `LAND=none`).
- **One picture for three tiles.** The ground's shaders are at the limit of 16 textures, so a land's painted tiles lie one under the other in one picture (`tools/kit/land_tiles.py`) that takes the place of the country's earth. They are read with `textureGrad` and a rim of their own on each side, so mips don't bleed from one to the next.
- **One uniform, not a shader per land.** All lands draw their ground and rock with the programs the wood has. Only the bare low steps of the chalk and the pass have one of their own (`SCARP_MAT`).
- **Settled wear in the land's own colours.** Where people walk is the simulation's; the damp, moss, puddles and leaves it lays are drawn in the wood only. Brown mud on chalk looked like a fault.

**Loose stones and banks follow the land.** Every broken rock (`brokenRock`) goes through `inLandRock`, so a cliff's fallen stones and a river's boulders are the land's own stone. A river's bank there is stony from brim to water: in the wood hanging grass hides the straight sides of the water's outline, and these lands have too little of it. A scarp's rock breaks up over its last strides, because its brim ended square where a ramp begins.

**One painted rock per land, laid by place** (2026-12-27). `textures/land-rock-<name>.png` goes over every stone from three sides by where it lies in the world (`landStone` in `land-look.ts`), and the stone's own colour is kept only as light and dark, so its cracks and ledges stay. Cliffs, slabs and fallen stones become one mountain without a texture each. A model with a face or turf of its own (the gate's figures, the chalk boulders) keeps those colours: `inLandRock`'s `own`. How large the picture lies is `ROCK_TILE`. The painter's snow drifts and winter turf stayed out: the snow is drawn by the ground's own shader (`landDrifts` puts it in the lee of whatever stands there), and roofs already have snow and only needed duller colours.

**Ground in large calm fields** (2026-12-27, from paintings over game stills). On the pass one slow noise in the shader (`passGround`) lays fields of straw-coloured winter turf on bare earth, longer along the wind; walked ground is always the earth. Grey grit with a stone every few paces was one even pattern from edge to edge, and snow the only shape on it. Chalk's combed long grass isn't painted over open ground any more, because its streaks read as water. Since 2026-12-28 the pass's earth is cold and dark with slate chips in it, and the turf lies in clear mats: a mat ends where the painting's own light blades do (they reach out by a length, not by a threshold on the noise, which left islands like mould where the field runs flat), darkens the earth beside it, and draws back from trodden ground, where the country's green tufts used to be laid over the earth. In play the warm brown earth had been a blur with nothing on it to tell its scale. The fields are the shader's alone: nothing that is placed knows where they are, so what should stand at a field's edge can't be laid out by them.

**Rocks need level ground.** The compiler turns away a scene where a rock hangs over a shelf's edge, and a slab of the pass is larger than the tree it stands in for. `dressLand` asks for level ground round each rock, clear of roads and tracks, and puts a smaller one or none where it doesn't fit.

**Turned down.** A texture array for the tiles: it was built first, and needed a unit the shaders don't have beside the country's earth. A land laid out from its own rules (a road that hugs a cliff): better, but every rule is a new way for a seed to fail.

**Landings don't fade.** A building's part that stands on the ground and is at most 0.75 m high never fades away in front of a wizard (`building/place.ts`), in any place: it is what they stand on, and the gate's steps vanished under whoever climbed them.

**A new land** needs a line in `LANDS` and a share in `DEALT` in `lands.mjs`, its tiles in `tools/kit/land_tiles.py`, its rock and both in `ktx2.json`, a number and colours in `land-look.ts`, a day in `hours.ts`, and an entry in `weathering.json`.
