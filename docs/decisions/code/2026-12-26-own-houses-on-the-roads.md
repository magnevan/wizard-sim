---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# The roads' houses are built by the building system, in the style of whoever lives there

**Decision.** The generated roads stand `tools/kit/buildings/village-*` in a look ([how looks work](2026-12-26-building-looks.md)) where they stood Meshy houses. The dark town is always `dark-town`, huts and sheds in the wood are `old-wood`, and a village is `road-village` or `old-wood`, dealt from the land's seed (`trip-scene.mjs` `builders`; a road in `ROADS` can name its own with `look`). The farmhouse, barn, inn, town house, woodland hut and sawmill models stay in the kit for now, only because random roads dealt before this one stand them: three of the kept ones (`game/kept-lands/`), and those already copied to somebody's machine. A test fails if a kept road stands a piece that is gone.

**Why.** Building the villages in the building system is the user's rule, and one village in one way of building reads as one people's.

**How it fits the ground.** The room a house takes is measured from its building file, not written down beside it, so a new shape needs no numbers here. The kinds rotate when one finds no room, so a narrow place gets a small house instead of none.

**What it costs.** At five spots in two villages and the dark town, 5 to 45% more draw calls and up to a third more triangles than the models (330 calls and 740,000 triangles at the most, shadows included); partly because the villages have more houses. Random lands come out about as often as before: 13 of 112 seeds against 17 of about 150.

**Limits.** `chalk-hills` isn't dealt, because no generated land is chalk yet. The goblins' barge hall stays a model: it is a boat propped on tree stumps, with no wall or door to build (`big_models.json`, "not buildings"). A house between the camera and a wizard thins to a low wall round its floor, as every building does; the models only had a hole cut in them.
