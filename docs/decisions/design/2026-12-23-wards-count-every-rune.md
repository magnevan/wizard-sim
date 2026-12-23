---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Every rune of a ward adds as much as the first

**Decision.** An elemental ward cuts its element to a half, a quarter, a sixth, then an eighth with one to four runes of it, and splits what is left evenly between your health and your Concentration. 100 Fire damage costs a one-rune Fire ward 25 and 25, and a four-rune one 6.25 and 6.25. Counting health and Concentration as one pool, 200 / 400 / 600 / 800 damage takes 100 of it. A plain Shield is unchanged: 25 health and 75 Concentration, for every element and every blow.

The rule covers everything the element does to your health: the hit, the burn as it burns, and the extra a soaked wizard takes from Lightning. This replaces the numbers for elemental wards in [the playtest record](2026-12-23-playtest-numbers.md).

**Why.** The user found that wards hardly improved with more runes. One rune stopped 75 %, two 79 %, three 81 %, and every point stopped cost the same, so the second Fire rune saved 4 health of a 100-damage hit and cost 1 more Concentration. The user, on growing it by the spells' 1.2: "1.2 scaling might be a little intense, but I think we can keep it at 1.0." So wards differ from [the spells' 1.2](2026-12-23-a-doubled-rune-counts-more.md) on purpose: a ward's runes work on every hit for as long as it stands.

The even split is a number of its own (`CASTING.wardSpecific`). It does not depend on how large the Concentration bar is, which may change through the game.

**What follows.** A deep ward makes you nearly immune to one thing. A blow or an arrow still passes it. The chill a Cold ward lets in and the disruption an Arcane ward lets in shrink by the same rule. Stone armour coated in Fire resists burning by the same rule. Coated barriers keep their own, flatter one (`STRUCT.wardPerRune`).

**Rejected.** Making only the Concentration cheaper: the damage that leaks through would still kill you at the same time.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23.
