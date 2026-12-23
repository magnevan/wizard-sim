---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Orbs, auras and spiky walls hit like the spells they came from

**Decision.** Whatever a spell leaves standing uses the spells' element damage (`DAMAGE`), times one number of its own (`STRUCT`), and follows the spells' rules: an extra rune adds 1.2, only Arcane's own share ignores a ward, and each Arcane rune disrupts by 12 times the number.

- **Orbs 1.6**, as a burst or a strike, for every element; one cast's orbs together still do 1.5 of that.
- **Auras 0.2 each half second** to everyone near: Fire's all as burn, Ice's as stabs, Steam's with a scald. Lightning's is 0.35, because it arcs to one body at a time.
- **Touching a wall 0.4 each half second**, for an ice wall's spikes and a coat on rock. A coated force field still bites for 0.5.
- **Only a strike shatters.** An aura's or a wall's steady stab leaves a frozen body frozen.
- **Weapons and guards stay as they were** (`GEAR`), on purpose: a second rune of the same element is worth 1.5 there and a mixed-in one 0.2.

**Why.** An Arcane rune counted as 9 in a spell and 16 in an orb, an Earth 10 and 28, and orbs had four multipliers by element. The user: "Maybe there's more tuning needed, but at least having it on the same baseline makes sense". On weapons: "The high level reasoning that's in place now seems to make sense to me. So maybe we keep it like that until testing tells us otherwise". The numbers were chosen to keep the ice wall, the Lightning aura and the Steam veil where they were.

**Trade-offs.** One rune's orbs, before and after: Earth 42 to 24, Arcane 38 to 22, Fire 50 to 40 with its burn, Ice 48 to 58, Lightning 15 to 24, Water 6 to 10, Cold 12 as before. The Ice aura goes from 6.4 a second to 9.6, the Fire aura from 6 to 6.6. Spikes on a rock wall go from 6.4 a touch to 9.6, the same as an ice wall's. An Ice orb now shatters the frozen for double, and an Earth orb floors a 100 HP body 78 % of the time instead of 86 %. Not played yet.

**Rejected.** One number for all auras: Lightning's would do a third less to its one target. Letting a stab shatter: an ice wall would undo a friend's freeze at once.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. `packages/sim/test/spell-table.test.ts`, "what a spell leaves standing".
