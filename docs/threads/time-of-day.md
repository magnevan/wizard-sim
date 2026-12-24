# Time of day and night lighting

Status: active; night and dusk built in the infirmary as a first try, waiting on the user's play through the checklist below; a morning mood for the opening built 2026-12-15, waiting on the user's pick ; the opening goes through a day since 2026-12-24 ([design](../decisions/design/2026-12-24-a-day-in-the-opening.md), [code](../decisions/code/2026-12-24-the-hours-are-numbers.md)) · Last touched: 2026-12-24
Record: [exploration](../explorations/2026-12-09-time-of-day.md) · [design record](../decisions/design/2026-12-09-time-of-day-per-visit.md) · [code record](../decisions/code/2026-12-09-night-lighting.md) · code: `game/packages/client/src/world/mood.ts`, `world/lamp-bake.ts`, `View3D.setMood` · branch `claude/fervent-keller-qab4j8`

## What's built

A scene has a mood, fixed for the visit: day (unchanged), dusk or night. At night the moon and sky are very dim, the infirmary's five lamps light pools that stop at walls (baked once at load), each wizard carries a small light, plants take the light they're given, and spells light what's round them from the existing pool of eight lights.

| Dusk | Night | A Fire spray at night |
|---|---|---|
| ![dusk](../reference/time-of-day/built-dusk.jpg) | ![night](../reference/time-of-day/built-night.jpg) | ![fire](../reference/time-of-day/built-night-fire.jpg) |

**To try it:** `?room=infirmary&mood=night&runes=1` (add `&ally=1` for a bot partner), or Tune › URL options › Time of day. The four Night rows under it change live.

## Morning (2026-12-15)

The morning the postings are read, for the whole `#opening` world: `?room=opening&mood=morning` (or Tune › URL options › Time of day). A low warm sun from the east with long soft shadows, a cooler violet sky fill, haze that thickens with depth below the party (gorge floors, cliff feet and the sea below fade toward a pale blue), stronger cloud shadows on the meadow, and a glitter on the water toward the sun. Wizards, enemies, spells and ground marks are kept out of the haze. Day stays the default. ([code record](../decisions/code/2026-12-15-morning-height-haze.md); numbers in `MOODS.morning`)

Day against morning at six stations of the review walk is in the project thread. Open: does morning become the opening's mood; the glitter is unchecked in a picture (no station looks at open sea in sun); ground warnings in morning are unchecked (no enemies on the walk).

## The checklist: what to get a feel for

Each line is a trade-off, with the knob that moves it. Verdicts go here as they come.

| # | Look at | The trade-off | Knob |
|---|---|---|---|
| 1 | **How dark the open ground is**, away from any light | Mood against finding your way and seeing what's coming | Night: moon and sky (`?nightlevel=` 0, 1, 3) |
| 2 | **Enemies in the dark.** In the Fire shot the goblins past the flame are nearly invisible | Darkness that hides things against a fight you can read. If it's too much: eye glints, a rim on enemies, or a higher moon | as 1; spawn goblins from Tools (F3) |
| 3 | **Ground warnings and HUD marks** at night | They aren't dimmed today. Should a goblin's red cone stay plain in the dark? | none yet |
| 4 | **The carried light:** its reach and strength, alone and with a partner | Seeing round yourself against the dark meaning something; it also costs a real light a wizard | Night: carried light (`?carry=` 0, 1, 3) |
| 5 | **Finding your partner** when they're out of your light | Each wizard's own light is what shows them | `&ally=1`, as 4 |
| 6 | **The lamps' pools:** size, warmth, how fast they fall off | Safe islands of light against a street that's simply lit | Night: lamp strength (`?lamps=` 0.5, 1, 2) |
| 7 | **Lamp light at walls and corners** (the boiler house, the tents) | Baked shadows are free but soft and from above only; a wall takes the light of the ground before it | none |
| 8 | **Bodies cast no shadow in lamp light.** Do you notice? | Fixing it needs live shadows, the expensive thing | none |
| 9 | **Under trees.** Lamp light passes through crowns as if they weren't there | The other choice is no light at all under a tree | none |
| 10 | **Fire and Arcane lighting the place:** ground, plants, walls, bodies | Already real lights; do they reach far enough and look right at night? | cast them (`&runes=1`) |
| 11 | **Spell light through walls.** Cast beside a building and look at its far side | Spell lights have no shadows | none |
| 12 | **Many spells at once.** Only the eight strongest lights are lit | Past eight, dimmer spells stop lighting the ground; at night that may show | a fight with `&ally=1` |
| 13 | **Are the effects too bright against the dark?** | Exposure is day's, so spells keep their brightness; an eye-adapting exposure would dim them | none yet |
| 14 | **Moon shadows on and off** | If you can't see the difference, night can skip the shadow pass | Night: moon shadows (`?moonshadow=0`) |
| 15 | **Plants near a lamp or a torch** | They take light as a soft mass, not leaf by leaf; too bright, too flat? | none |
| 16 | **The glow at a lamp's head** | A halo sprite; the lantern's glass itself isn't lit | none |
| 17 | **Dusk:** the colour, the shadows' length, lamps half lit | How orange before it's too much | `?mood=dusk` |
| 18 | **The well's crystal and the glyph lines** | They glow but light nothing; they could join the baked lamps (green), though the bake can't follow them lighting up mid-visit | none |
| 19 | **Frame rate, day against night at the same spot** | Not measured here (no graphics card). Expected: night no slower than day | Settings › Frame rate, F7 |

## Known limits

- The Arcane beam didn't show in my scripted night shot of the infirmary, so only Fire is checked in a picture; I didn't find out why.
- Only the infirmary has been looked at. The court and the practice ground take the same moods but have had no tuning; the practice ground has no lamps.
- Switching mood from the Tune panel recompiles shaders, so it hitches; in the game it will happen at a load.

## Next

- [ ] The user plays the checklist; verdicts into the table.
- [ ] From the verdicts: night's level, enemies' readability (2, 3), whether the carried light stays real lights.
- [ ] A colour grade in the last pass (exploration, recommendation 3), for dusk most of all.
- [ ] The campaign picks the mood for a visit, in place of `?mood=`.
- [ ] Frame times on the user's machine (19).
