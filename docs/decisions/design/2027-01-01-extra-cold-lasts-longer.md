---
status: proposed
date: 2027-01-01
topic: Spell grammar and elements
fights: [spells]
fights-line: In New combat only, extra Cold keeps enemies slowed for up to 20 s instead of 10
---
# Extra Cold makes the slow last longer

**Decision.** For the user to try, as part of [New combat](2027-01-01-new-combat-as-one-switch.md); off in the normal game. An enemy's chill can fill to twice a full one (`STATUS.chillMax`). What is over full adds no slow and no longer freeze. It only takes time to drain, so an enemy stays slowed for up to 20 s instead of 10.

- **Any Cold counts,** not only extra runes in one spell: a second ring, a held spray, standing in the freezing fog.
- **Enemies only.** Wizards and allies stop at a full chill, so an enemy's Cold or your own fog holds you no longer than before.
- **Fire** takes off as much chill as ever, so more Fire is needed to thaw an enemy through. Its burn loses no more than it does to a full chill, so Cold first and Fire after is no worse than before.
- **A freeze** still lasts as long as at a full chill. The body keeps half of all its chill when it thaws, the extra too, so it can come out fully slowed.

One Frost ring on an enemy held in place, s until the chill is gone (and s it is slowed by 40 % or more):

| Cold runes | Goblin, before | Goblin, now | Brute, before | Brute, now |
|---|---|---|---|---|
| 1 | 10 (8.4) | 11.7 (10.1) | 3.4 (1.9) | 3.4 (1.9) |
| 2 | 10 (8.4) | 20 (18.4) | 6.9 (5.3) | 6.9 (5.3) |
| 3 | dies of it | dies of it | 10 (8.4) | 10.3 (8.8) |
| 4 | | | 10 (8.4) | 13.8 (12.2) |
| 5 | | | 10 (8.4) | 17.2 (15.7) |

**Why.** One Cold rune already fills a goblin and three fill a brute, so runes past that added only damage, which is low for Cold. The user, on a proposal that they should freeze instead: "I don't know about freezing. But maybe we can allow chill to go above 100% but without extra effect? So duration is just longer" (chat, 2027-01-01). The ceiling, enemies only and how Fire meets it are Claude's picks.

**Trade-offs.** Big enemies gain only from the fourth rune on. A crowd of small ones can be slowed for 20 s by two runes, which makes walking away from them easier, and New combat is meant to make that harder. If it does too much, lower the ceiling first.

**Rejected.**
- *Extra Cold freezes even the dry*: see the user's words above.
- *No ceiling*: by the formula, a body as small as a goblin that lived through five runes would stay slowed for about a minute.

**Record.** Thread "Make extra frost runes last longer", 2027-01-01. `addChill` in `game/packages/sim/src/hit.ts`.
