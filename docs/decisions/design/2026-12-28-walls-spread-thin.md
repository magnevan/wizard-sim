---
status: accepted
date: 2026-12-28
topic: Balance and tuning
---
# Shield walls and rings are much weaker, and a ring is an arc spread thin

**Decision.** The user (chat, 2026-12-28): "I've discovered that shields are very OP currently and need a severe nerf". They didn't say which use of Shield, so every one was measured, and the cut is deepest where the numbers were worst.

| | Before | Now |
|---|---|---|
| Strength or coat of a ring or a long line | an arc's on every piece (16 pieces, so three times an arc) | an arc's in total, spread over the pieces |
| A ring's stored magic (charged rock) and regrowth (hedge) | an arc piece's on every piece | spread the same way |
| Ice wall | 70 HP a piece, 15 s, stabs at 0.4 without end | 50 HP, 10 s, stabs at 0.2, each stab costs the piece 5 HP |
| Coated field's bite | 0.5 of a hit, ten bites a piece for each rune | 0.3 of a hit, six bites a piece, whatever the runes |
| Rock wall | 120 HP a piece, 25 s | 80 HP, 15 s |
| Elements coating a rock wall, on whoever touches it | 0.4 of a hit | 0.2 |
| Stone armour, one Earth | 60 HP | 30 HP |
| Plain or coated field, Concentration a point of a blow | 0.25 | 0.5 |

Each extra rune's share came down with them (`STRUCT`, `CASTING.barrierBlow`). More runes in a coat still make each bite stronger; they no longer also add bites, which made a coat grow with the square of its runes.

**Why.** A wizard stood still in one ring for 20 s while a pack attacked ("nova" is the same runes cast as a ring without Shield):

| One cast | 8 goblins: killed, health lost | 16 goblins | Now, 8 | Now, 16 |
|---|---|---|---|---|
| Fire nova, one rune | 7, 261 | 7, 356 | same | same |
| Fire nova, three runes | 8, 93 | 16, 164 | same | same |
| Shield + Fire | 8, 0 | 13, 110 | 0, 220 | 0, 235 |
| Shield + three Fire | 8, 0 | 16, 0 | 8, 0 | 10, 190 |
| Shield + Ice | 8, 0 | 16, 0 | 1, 220 | 0, 215 |
| Shield + Earth | 0, 0 | 0, 0 | 0, 180 | 0, 125 |
| Shield | 0, 190 | 0, 210 | 0, 220 | 0, 235 |

A ring with an element in it both hid you and out-killed the attack spell of the same runes, for no aim and no risk. Shield + Fire still does 144 damage to eight goblins, under the nova's 239, as something you get on top of the cover.

**Kept.**
- **Wards on yourself** (three quarters off for a plain one, and what more runes of an element do). The user set both numbers on purpose, and a ward was the mildest of the lot: standing still against eight goblins for 40 s it turned 595 damage into 360.
- **The goblin shamans' glass**, which used the same number for blows, keeps its old toughness (`HEX.blow`).
- **Guards**, the shields held as weapons. They weren't measured here; the Bulwark's turn came the same day ([record](2026-12-28-the-bulwark-protects-when-raised.md)).
- What rock and ice cost: a Binding and their runes, no Concentration.

**Rejected.**
- Charging Concentration for rock and ice: the difference between force and matter is what tells them apart.
- Cutting numbers only, without spreading them: a ring would still have been three arcs for the price of one.

**What to watch.** A small arc between you and a pack still stands about as long as you like against goblins, who mostly walk round it. Where they can't walk round, as in a corridor, it will be stronger than here. A brute still doesn't attack a plain ring (issue 623), but his slam reaches over it.

**To try others.** The Tune panel (F2), under Shield & Sigil and Concentration.

**Measured** with scripted wizards in the real sim, who stand still or fire straight ahead. Nobody has played it yet.
