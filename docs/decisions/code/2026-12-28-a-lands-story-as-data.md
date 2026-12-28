---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# A wide land's trouble is a list to deal from, and is kept with the land

**Decision.** `tools/wilds/land-story.mjs` lists the troubles of wide lands as data: the place each comes from, who works for it off the roads, what the village nearest to it is, and who is on the roads. `region-scene.mjs` deals them in an order from dice of their own (`<seed>/story`) and takes the first whose cause its ground has room for. The land's file keeps `story`: its name, cause, the beset village, the odd find, and `from` and `to`, both empty.

**Why.** The roads' own list (`STORIES` in `roads.mjs`) says what lies early, midway and late along one road, which a land with circles of roads hasn't got. Distance from the cause says it instead. Dice of their own, so that a change to the roads doesn't change what a land is about. `from` and `to` are for a trouble that comes out of a neighbouring land or leads on to one, which Magne would like later; nothing reads them yet.

**What it rests on.** The dark town takes the most room, so whether it fits is only known once the roads and tracks lie. A land that dealt it and has no room for it is a goblin chief's instead, whose camp is there already.

**A village at peace** (`calm`, `calm2`) is a stop with nobody in it, beaten from the first tick, so everything that asks whether a stop is over needs no second rule. The villages keep their own ids because markers are named by them.
