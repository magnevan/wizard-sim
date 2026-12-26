---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A camp is laid out by the sim where the party puts it, and no scene knows of it

**Context.** A party can [make camp anywhere in the wild](../design/2026-12-26-camp-anywhere.md), [placed by hand](../design/2026-12-26-camp-by-hand.md), on roads that are also dealt from fresh seeds.

**Decision.**
- `game/packages/sim/src/night-camp.ts` holds the whole camp: its numbers (`NIGHT`), its phases, who comes and where everything lies. It works in any room whose mode is a trip's, and needs nothing from the scene.
- `layOut` checks one spot: open, level ground in most of 24 directions round the fire, and a bed for each player at its place or as near round the ring as there is room. `tryCamp` runs it every tick while somebody holds a camp, at the cursor and at most eight spots round it, and `setUp` once more in the dark. Where it all lies is state (`w.night.at`), since it follows from where somebody pointed.
- The key and every choice on the menu travel as `CAMP_PRESS` in `press0`, with what it says in `press1` (`CAMP_SAY`), like a click on a ward. Putting something down is the cast button and letting go of it the clear button, so that a gamepad needs nothing of its own.
- A mode's `hands` hook filters a seat's input before their wizard acts. A camp uses it to keep them from casting while they hold something, and until they let go of the button that put it down, and to walk them to their seat.
- Runes from attuning are counts in the camp's own state, added by the mode's `runeGift` hook on top of everything, past the cap that the cheats keep.
- The night's way in is one of 24 directions with a way on foot to the camp, a road's weighing more, followed down the field that enemies walk by (`wayFrom` in `nav.ts`) to the first trap or as far as the watch sees. Open ground alone isn't enough: `clearWay` knows nothing of ledges, and somebody who started behind one kept the night from ever ending. So each visitor gets a free spot that `canStand` says has a way to the party.
- The client draws the camp itself (`view3d/night-camp.ts`). Nothing in it blocks the way, but nobody can stand in the fire.
- While the fight or the dark has the party, the road's own director waits: `tickNight` returns true. After a morning the road's hours run over what is left of the road (`daysShare`), so that a day follows with its own evening.
- What outlives a land goes on as a short list of whole numbers (`nightCarry`, `nightBring`): the hour, last night's meal and the attuned runes. A camp stays behind, so `nightLeave` packs it up first, inside a tick, or what was laid would be lost. The next land's light is never earlier than the hour they came with, until they have slept; without that each road's own hours would turn the day back. A road that begins in a morning or a storm keeps to those hours only on the day that began there (`ownDay`): after a night, or coming from another land, the day runs from clear light to dusk.
- The night's visitors carry a `trip.stop` tag past every stop's own (`NIGHT_VISITOR`), so that they fight like anybody and no stop counts them.
- The fire's light is one number that all lit materials read (`mdFire` in `world/mood.ts`), added in the shader's lamp light. A `PointLight` would have changed the number of lights and so built every shader again, in the middle of play.

**Rejected.** Three ways in with stakes, picked by the sim: the user wants to place traps themselves. A clearing on every generated road, found by markers: built first, and turned down by the user, who wants to camp where they like. A test room with its own mode: the user wants to meet the mechanic on the road. One of the road's stops (`trip-stops.ts`): a stop is a fight that is there before you come. Dead knights among the visitors: one so big wedged itself in among the camp's things.

**Known limits.** Somebody comes every night (`NIGHT.comes` is 1), since a first camp where nothing happens shows nothing; the user's wish is a hidden chance that a watch makes smaller. Tiredness is not built, nor is ground that is quietly safer. In a cut between rocks there is no room. The numbers come from test wizards in pairs, who are worse at this than people.
