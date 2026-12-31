---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# The tide stone: hurt less, control more, as a trial

**A thing to try, off in the normal game.** With the set **Side by side** on ([changes to try together](2026-12-31-changes-tried-together.md)) every wizard carries a tide stone, a round chip in the row over the runes. Turned on, whatever you do to enemies deals half its damage, burning with it, and your Water and Cold control them half again as much: Water soaks and shoves more, Cold and Ice chill more, so freezes come sooner, also on big enemies. That goes for auras, waves and guards as well as spells. It starts turned off. A click turns it on or off after 3 seconds, also in a fight, and a second click before that calls it off. It is off again in each new land, as the chip shows.

Not changed: wards and healing, Lightning's stuns, Earth's knockdowns, Arcane against magic, fire burning on the ground, and what you do to friends and yourself. The numbers are knobs (F2, "Tide stone").

**Why.** The user wants room for a supporting style, and had the idea of "items that reduce the primary effect of your spells, but proportionally add to the secondary effect", with a way to pause them. Of the elements: "water and frost are more typical control elements, so it feels like those would be the elements we'd want to enhance". Those two pay for their effects in damage already, so losing more of it costs them nothing by itself. The price is on everything the wearer does, Fire included: they leave the killing to a friend.

**The switch.** The user: "It just seems a little risky to have no ability to disable it given the downside", with a few seconds' wait as good as only out of combat. The wait keeps anybody from freezing with it on and striking with it off.

**Measured** with two scripted wizards without friendly fire, nine fights with half as many enemies again, 8 tries each; one plays `person`, the other casts Water on the dry and Cold on the wet (`chills`, `tools/packs/bench.ts`):

| The second wizard | Health bars lost, each | Fights won | Lasted |
| --- | --- | --- | --- |
| Water and Cold, no stone | 0.40 | 92 % | 46 s |
| Half damage and nothing for it | 0.52 | 85 % | 58 s |
| Half damage, 1.5 times the control | 0.38 | 86 % | 55 s |
| Half damage, twice the control | 0.37 | 83 % | 53 s |
| Half damage, three times | 0.33 | 93 % | 50 s |

So at 1.5 the stone pays its price back and no more, in a longer fight. The scripts don't make use of a friend's freeze, which people can. Differences under a tenth say little.

**Not decided.** Whether it becomes one of the [items stories give](2026-12-29-items-from-stories.md), taking one of the two places. As a trial everybody has it, so that nobody has to find it first.

**Rejected.** Longer stuns and knockdowns too: the user wants it to be about Water and Cold. Life in the same item: healing has no second effect to trade for.
