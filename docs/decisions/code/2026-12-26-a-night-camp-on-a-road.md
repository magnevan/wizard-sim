---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A night camp is a stage of its own on the road, found by its markers

**Context.** The user asked for [making camp](../../ideas/make-camp.md) in the game itself, for an evening with a friend, on roads that will also be dealt from fresh seeds.

**Decision.**
- `game/packages/sim/src/night-camp.ts` holds the whole camp: its numbers (`NIGHT`), its phases and who comes. It goes by the markers `night-*` alone, never by a room's name, so a road without them has no camp and a new road needs no code.
- `tools/wilds/trip-scene.mjs` gives the camp to the clearing nearest to three quarters of the way, in place of that clearing's find. A thing the others left (cart, barrel, crates, blankets) is left out where there is no room for it, so that a tight clearing doesn't cost the seed.
- While the fight or the dark has the party, the road's own director waits: `tickNight` returns true. The road's hour stands still from the moment the fire is lit; the night moves it.
- The night's visitors carry a `trip.stop` tag past every stop's own (`NIGHT_VISITOR`), so that they fight like anybody and no stop counts them.
- They stand where the ground is open from the stakes, measured along the path for the first way in. Measured straight from the fire, a log or a cart in between pulled them right up to the beds, and a bell bought nothing.
- The fire's light is one number that all lit materials read (`mdFire` in `world/mood.ts`), added in the shader's lamp light. A `PointLight` would have changed the number of lights and so built every shader again, in the middle of play.

**Rejected.** A test room with its own mode: the user wants to meet the mechanic on the road. One of the road's stops (`trip-stops.ts`): a stop is a fight that is there before you come, with nothing to do beforehand. Dead knights among the visitors: one so big wedged itself in behind the camp's own things and could not be reached.

**Known limits.** Somebody comes every night (`NIGHT.comes` is 1), since a first camp where nothing happens shows nothing; the user's wish is a hidden chance that a watch makes smaller. Tiredness, choosing the spot and finding supplies are not built. The numbers come from test wizards in pairs, who are worse at this than people.
