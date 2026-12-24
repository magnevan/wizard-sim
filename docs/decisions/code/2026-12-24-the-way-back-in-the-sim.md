---
status: accepted
date: 2026-12-24
topic: Sim and determinism
---
# The way back keeps its own clock, and draws its lamps as covers

**Context.** The opening's end lights lamps one by one, walks the sergeant home and lights a lantern for each wizard, in co-op with late joiners. The last fight is built at the same time in the same place.

**Decision.** `sim/src/homecoming.ts`, a wrapper outside the court's (`withHome`).

- **State of its own** (`w.home`), begun by `RS.over` and nothing else of the court's, so the fight can change freely. It holds the tick at which each group of lamps and each seat's lantern lit; the view works out everything else from those.
- **Progress is measured along a fixed line** (`HOME.way`) to the nearest point on it, so somebody who cuts a corner still lights the lamps. The line follows the paving the morning's guide takes: a straighter one over the garden catches walkers on a lamp and a low wall.
- **The sergeant's place is a point that moves along that line** at the foremost wizard's smoothed pace, and her body walks to it. Out of everybody's sight she is put on the line, so nothing on the way can hold her up for good. She passes through wizards (`Mode.passes`).
- **Going ahead is a state of its own for the two together** (`WALK.leads`, begun by `mayLead`), not a rule per walker: when each decided for itself, a quarter-second step made her follow the wizard while Bram walked to the stair alone. Until they set off (`HS.off`) it can be called off and begun again; after that it is used up, so they can't run ahead twice. If something holds her up on the way, the view still goes at 24 s and the lamps light late in it.
- **A dark lamp is a cover over the lamp's own glass** (`view3d/homecoming.ts`), one instanced mesh for all of them. The street lamps share one glass material and the passage's lanterns are part of a merged building, so neither can be switched one by one. The cover carries the glass's picture, so a lit one looks like any other lamp. The fader asks nothing of covers, so they ask it: with the passage faded out of the way its lanterns' covers and light go too (`fade.ts` `passageGone`).
- **The people are scenery** drawn by the client and block nobody. Where each is follows from the time since the first lantern lit (`waiting`), so nothing of them is kept.
- **A lantern's light is laid over what is behind it**, amber and half clear, with one weak point light. Added light, or a strong lamp, turns stone and robes white in the opening's sun.
- **How far evening has fallen is a number in the sim** (`homeDusk`), so every screen, a late joiner and a rollback have the same light. It has a fastest rate, so a blink to the way's end doesn't switch the light. The client only moves numbers the golden mood's materials already read (`world/mood.ts` `setDusk`, `EVENING`): a mood of its own with baked lamps would recompile every lit material and bake a lamp map in the middle of play. The contact shade, baked at load, and the leaf shade keep the sun the mood was set with: looked up along a sinking sun, the leaves' pattern would slide over the ground at several u/s.
  *Changed since:* the evening is now the end of a whole day of hours, `setDusk` and `EVENING` are gone, and the lamps' light is packed at load: code/2026-12-24-the-hours-are-numbers.
- **The west road and the street lamps** come back by the bend's own `relightWestRoad`.

**Rejected.** A material for each lamp, as the infirmary's road has: it needs the map's pieces named, and doesn't reach lanterns built into a wall. Bodies in the sim for the people: a dozen for something nobody can touch.
