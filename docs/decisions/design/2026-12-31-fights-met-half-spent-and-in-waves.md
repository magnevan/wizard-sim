---
status: proposed
date: 2026-12-31
topic: Enemies
---
# Fights to rate, met half spent or in groups that overlap

**Decision.** Four fights with enemies the user has just rated, on the same open turf:

| New fight | Its twin, already rated | What differs |
|---|---|---|
| A gang, when you are spent | A gang on the turf | You start with 10 Concentration and no Fire, Arcane or Lightning rune, and count as in a fight, so a Blink is about 5 s away. All of it comes back as usual. |
| Six bows, when you are spent | Six bows on the turf | The same |
| Another gang on the turf | A gang on the turf | Two more gangs, each while three of the last still stand |
| Goblins coming over the turf | A crowd on the turf | Bows, then bows and a brute, each while five of the last still stand |

A fight can say what its wizards have left when it begins (`spent`).

**Why.** The user, of the fights before these (chat, 2026-12-31): "they are all waveless, meaning your initial rune pool is very important compared to your regen. Most fights in the wild seemed to be longer, and that'll affect how difficult these feel a lot. Some of these groups that were trivial to fight would've been very difficult if I encountered them on low concentration or with a bunch of runes on cooldown."

**What the scripted wizard says** (at the user's level, 5 or 6 tries, health bars lost): one gang 0.18, spent 0.65, three gangs 0.92 with a fall in some tries; six bows 0.16, spent 0.44; the crowd 0.50, with those who follow it 0.55. Waves with time between them make a fight easier ([the trial of waves](../../../game/packages/sim/src/challenges/waves.ts)), so these overlap.

**What it can't tell.** The user knows the twins by now, and the wave fights have more enemies, so a higher rating there is not only the waves.

**Tried.** 35 Concentration, out of any fight: it comes back at 15 a second then, and a Blink was there after a third of a second.

**Record.** `game/packages/sim/src/challenges/after-1.ts`; `spent` in `challenge.ts`.
