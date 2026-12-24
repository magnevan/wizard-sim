---
status: accepted
date: 2026-12-24
topic: Spell grammar and elements
---
# One Water and one Cold hold a goblin for over 5 s, and nobody is frozen for good

**Decision.** On enemies a freeze lasts 6 s at the least chill that freezes and 10 s at full chill (`STATUS.freezeShort`, `STATUS.freeze`; they were 3 and 8 since [this morning's doubling](2026-12-24-freezes-last-twice-as-long.md), 1.5 and 4 before). A barely wet body loses a quarter of it, not half (`freezeDry`). A wizard's or ally's first freeze lasts as long as before (`freezeOwnShort`, `freezeOwn`, `freezeOwnDry`: 1.5 to 4 s). The Rime kite's parry stays at 3 s.

**A body tires of the ice.** Each second spent frozen takes a twelfth off the length of its next freeze, and each second out of the ice gives that back (`freezeTires`, `freezeRests`). What would hold for less than 0.5 s doesn't freeze. It holds for every body, wizards too: one frozen for 4 s and again at once is held for 2.7 s, not 4. The Rime kite's parry always holds its full time, since the enemy's own swing sets it off, but it tires like any other ice. Statues that the cold store or the quarry keeps frozen aren't tired by it. A freeze that is broken early costs little, so breaking pays and holding doesn't.

**Why.** The user, after the first doubling, told that one Cold rune still held a wet goblin for only about 2.6 s: "I think we can potentially bump freezes up even more, to really get the payoff". The payoff is the third cast: Earth or Ice that breaks what is frozen. So the freeze nearly everybody makes, one Water then one Cold, is the one to judge by, and the short end went up most. The tiring rule and all the numbers are Claude's.

**Measured.**

| Placed runes, one of each | Before | Now |
|---|---|---|
| Goblin, Water then Cold | 4.0 s | 6.8 s |
| Goblin, Cold then Water | 2.6 to 2.7 s (4.3 with a long hold) | 5.6 to 5.7 s (7.2) |
| Brute, Water then Cold | 3.0 s | 6.0 s |
| Share of a minute a goblin or brute is frozen by one or two wizards who only soak and chill him | 94 to 98 % | 57 to 58 % |

The opening's fights with test wizards (one, two and four; four seeds, eight for the bend and the floes): none got a third shorter.

- **The quay:** the same.
- **The bend:** one and two wizards still need four breaks, in 9 to 11 s; the whole bend takes one wizard 14.5 s or more. Four are as before.
- **The quarry's hammer:** one wizard still has both brutes broken on the slab in 41 to 47 s, and leading them there still costs less health than fighting elsewhere, for one, two and four.
- **The quarry away from the hammer:** Water and Cold got a little worse, as a brute can't be held any more: one wizard finished two runs of four in 100 s, where all four did before.
- **The floes:** as long as before. One wizard with Cold loses 164 health on the average of 24 runs, 153 before; two and four lose 26 and 13 % more, and three 38 % more (121 health each, from 88), with 19 falls in 16 runs where there were 8. Much of it is from each other's spells, as they all go up to the same frozen goblins; when they leave the frozen alone, three do as well as before. The test's limits for Cold went up for it.
- **The court's last fight:** four wizards with Water and Cold lose 40 % less health, and 35 goblins come out instead of about 60, because the frozen ones take up the room for new ones. One and two are as before.

**Trade-offs.** The tiring isn't shown anywhere, so somebody who freezes the same brute three times in a row may wonder why the third is short. The ice gives no sign before it breaks either, which matters more the longer it holds (issue #832).

**Rejected.** The longer freezes without the tiring rule: Water and Cold in turn held one body 95 % of the time, as it already did with the old lengths. Making him unfreezable for a while after a thaw: a switch where an amount does.

**Record.** `freezeTime` and `tickStatuses` in `game/packages/sim/src/hit.ts`; tests in `game/packages/sim/test/status.test.ts`.
