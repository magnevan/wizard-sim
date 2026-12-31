---
status: prototyping
pillars: [2, 3, 4, 7]
related: [../explorations/2026-11-27-spell-pass.md, spell-grammar.md, element-economy.md, enchantments.md]
---

# World spells

## One-liner
Hold Shift+Space to turn the weather over the fight you are in: rain, a storm, falling rocks, slowed time. It's made from a Sigil and the same runes as every other spell, and it touches everyone in the fight, you included.

## Where it stands
Built on 2026-12-30: [the decision](../decisions/design/2026-12-30-weather-over-the-fight.md) has the nine weathers, the mixes and how weathers meet; [the design it came from](https://claude.ai/artifact/Trh1xEh1RBXC7K9emmFG6J) has the reasoning. Numbers: `WEATHER` in `game/packages/sim/src/config.ts` (Tune, "World spells"). They are first guesses.

## In the hands
You queue a Sigil with other runes and hold Shift+Space. The weather spreads out from you over the ground while you stand exposed for 2 seconds; then it holds for 30. You fight on with one Sigil fewer. Your partners see it spread and cover you, then play inside it: rain makes every Lightning bolt deadly, including theirs.

## Why it's interesting
- It does little alone and changes what every other spell does.
- Players make the level twists pillar 6 welcomes ("a place where fire runs hot") for themselves.
- The cast gives co-op a moment: one calls it, the others hold the line. Water and Lightning cancel in a queue, so a thunderstorm takes two casts, best by two wizards.
- It is an answer to crowds, archers and long fights, and a poor one to a single brute.

## Open questions
- Is weather worth a Sigil when Haste costs the same one?
- Drought: do burning goblins touch others before they fall, and do you see the fire jump? If not, burns that last longer for everyone are the simpler version.
- Is hail too strong, and four weathers at once too much to read?
- Is it unlocked late, and which enemies call it (a shaman's rain) or clear it?

## What was dropped
The outline of November had one weather at a time with its runes locked, time slowed by Sigil, Nullify by Shield, and mixes a queue can't hold (Water + Lightning, Earth + Lightning: they cancel). For Fire it weighed flare-ups, a heat wave, wildfire and ember fall; for Arcane, a raised deep field or rifts. Wildfire became Drought, and Arcane clears the sky.
