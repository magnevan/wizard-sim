---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A camp is laid out by the sim where the party stands, and no scene knows of it

**Context.** A party can [make camp anywhere in the wild](../design/2026-12-26-camp-anywhere.md), on roads that are also dealt from fresh seeds.

**Decision.**
- `game/packages/sim/src/night-camp.ts` holds the whole camp: its numbers (`NIGHT`), its phases, who comes and where everything lies. It works in any room whose mode is a trip's, and needs nothing from the scene.
- `layOut` looks for room when the camp is asked for, and again when it is set up. It tries spots outward from whoever asked. A fire needs open, level ground in most of 24 directions and three ways in that lie well apart. The ways that are open furthest win, and one down the screen counts for less because the runes' panel covers it. Beds, stone and log go to the nearest free place to where they would best lie.
- Where it all lies is state (`w.night.at`), since it follows from where somebody stood. The search costs a few milliseconds at worst, on the tick of the press and the tick it is set up, never every tick.
- The key travels as `CAMP_PRESS` in `press0`, like a click on a ward.
- The client draws the camp itself (`view3d/night-camp.ts`). Nothing in it blocks the way, but nobody can stand in the fire.
- While the fight or the dark has the party, the road's own director waits: `tickNight` returns true. After a morning the road's hours run over what is left of the road (`daysShare`), so that a day follows with its own evening.
- The night's visitors carry a `trip.stop` tag past every stop's own (`NIGHT_VISITOR`), so that they fight like anybody and no stop counts them.
- The fire's light is one number that all lit materials read (`mdFire` in `world/mood.ts`), added in the shader's lamp light. A `PointLight` would have changed the number of lights and so built every shader again, in the middle of play.

**Rejected.** A clearing on every generated road, found by markers: built first, and turned down by the user, who wants to camp where they like. A test room with its own mode: the user wants to meet the mechanic on the road. One of the road's stops (`trip-stops.ts`): a stop is a fight that is there before you come. Dead knights among the visitors: one so big wedged itself in among the camp's things.

**Known limits.** Somebody comes every night (`NIGHT.comes` is 1), since a first camp where nothing happens shows nothing; the user's wish is a hidden chance that a watch makes smaller. Tiredness is not built, nor is ground that is quietly safer. In a cut between rocks there is no room. The numbers come from test wizards in pairs, who are worse at this than people.
