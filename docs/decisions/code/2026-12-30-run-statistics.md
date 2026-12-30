---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# A run's statistics are counted beside the sim, from a listener it never reads

**Context.** The user wants statistics of a run, for a look back after a land and to analyse play: favorite spells, what each rune was worth, who was dangerous, what friends did for each other. The meters in F4 guess the spell from events, which don't carry it, and a burn or a held beam leaves no event per tick.

**Decision.** `World.tally` (`sim/src/tally.ts`) is told where it happens: runes paid and given back, harm, healing, what wards hold. It isn't in the world's state and the sim never reads it, so it can't change a match; without a listener each place costs one check. `client/src/run-stats.ts` adds it up, on a live world or on one replayed from F9 reports (`npm run run-stats`).

**A hit is led back to its cast by the elements it carries**: the wizard's newest cast with the same ones. A burn is its lighter's. Kills go to the last who hurt the body within 2 s. On seven recorded wizards' runs 99 to 100 % of the hits that carried elements found a cast.

**Favorites are counted in fights.** Heals and blinks between fights drowned the rest (the user, 2026-12-30), so each spell also has the casts made from 4 s before a blow lands to 5 s after one, by anybody.

**Damage and favorites take only spells that can hurt** (the user, 2026-12-30): `hurts` on a spell asks its rune numbers, so a Fire blink counts and a plain one doesn't. What stands in the way (a wall, a shield, stone armour) counts once its coat has hurt somebody.

**Protection is told by what stopped the blow, not by casts**: a plain ward, an elemental one, floating rocks, a raised guard, a parry, a wall. Beside it stand how much of the fighting each was worn, what hurt with nothing in the way, how long before a fall the last cover ended, and saves: a wizard left standing with less health than their protection had kept off in the 5 s before, looked at as it stops a blow. A Life ward stops nothing, so it isn't cover.

**In a match only confirmed ticks count.** A tick is stepped on guessed inputs and stepped again when they were wrong, and each time tells everything anew. So the count puts what it is told on a tape, by tick; a tick that begins again wipes its own piece and all after it, and a piece is counted once its inputs are known and it is a second old. The page after a land ([design](../design/2026-12-30-the-page-after-a-land.md)) is made from that, by each player's page for itself, with nothing sent.

**Rejected.** Carrying a cast's number through every missile, wall, aura and burn: exact, but new state in every pool, sent over the network and hashed, for a mix-up that needs two casts of the same elements in flight. Reading it all from events: they show, they don't account, and some harm has none.

**Limits.**
- What a set piece takes by itself (a boar's charge, falling ice, an ox) isn't told, nor what a story gives back (a meal, a mending necromancer).
- A wall is credited with the whole blow dealt to it, which may be more than it had left. Its amount isn't in a wizard's share of damage stopped. One blow that breaks several wizards' walls is the first one's.
- What a raised guard takes off an element all the time isn't told, only blows it meets.
- Buffs on a friend (Haste, Opening) aren't counted, only healing and wards.
- An aura put on a friend: its healing is credited to who gave it, its damage to the wearer.
- A fight is anybody's: a heal while a friend fights far off counts as in one.
- Two weapons of the same elements, or a turret and its twin, are one to the count.
- Harm a boss passes to another body (the necromancer's dead, the chair's bearers) stays with the spell that did it; what he is given back is taken off again.
- Who joins a match, or loads its page anew, counts from there on, so their page tells less than the others'.

**Checked** by playing three co-op lands and one of 49 minutes again, comparing each body's health with what was told, tick by tick (`client/test/run-stats.test.ts` does it for a small fight).
