---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# A run's statistics are counted beside the sim, from a listener it never reads

**Context.** The user wants statistics of a run, for a look back after a land and to analyse play: favorite spells, what each rune was worth, who was dangerous, what friends did for each other. The meters in F4 guess the spell from events, which don't carry it, and a burn or a held beam leaves no event per tick.

**Decision.** `World.tally` (`sim/src/tally.ts`) is told where it happens: runes paid and given back, harm, healing, what wards hold. It isn't in the world's state and the sim never reads it, so it can't change a match; without a listener each place costs one check. `client/src/run-stats.ts` adds it up, on a live world or on one replayed from F9 reports (`npm run run-stats`).

**A hit is led back to its cast by the elements it carries**: the wizard's newest cast with the same ones. A burn is its lighter's. Kills go to the last who hurt the body within 2 s. On seven recorded wizards' runs every hit that carried elements found a cast.

**Rejected.** Carrying a cast's number through every missile, wall, aura and burn: exact, but new state in every pool, sent over the network and hashed, for a mix-up that needs two casts of the same elements in flight. Reading it all from events: they show, they don't account, and some harm has none.

**Limits.**
- What a set piece takes by itself (a boar's charge, falling ice, an ox) isn't told, nor what a story gives back (a meal, a mending necromancer).
- Buffs on a friend (Haste, Opening) aren't counted, only healing and wards.
- An aura put on a friend: its healing is credited to who gave it, its damage to the wearer.
- A step replayed after a rewind tells everything again. A live count in an online match has to take confirmed ticks only, as the match log does. That is for when the screen is built.

**Checked** by playing three co-op lands and one of 49 minutes again, comparing each body's health with what was told, tick by tick (`client/test/run-stats.test.ts` does it for a small fight).
