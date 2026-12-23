---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# Wards from several casters stand together, and never multiply

**Decision.** Each caster can keep one ward on you, so a friend's ward no longer replaces yours. One rule settles them all: **the best ward answers, and wards of the same kind split the cost.**

- **Plain with plain:** the same quarter gets through as with one, and the casters pay for the rest between them.
- **Two against the same element:** the stronger one sets what gets through, and both casters split its cost.
- **An elemental ward with a plain one:** the elemental one answers its element, at its lower price. The plain one answers everything else, blows and arrows included, and pays nothing for the first.
- **Stone armour with a plain one:** the stone meets a hit first, for free. What breaks through meets the glass.
- **Life with any ward:** both hold. Two Life wards give the stronger one's health, and their casters split its upkeep by their Life runes, each paying a plain ward's upkeep at least.
- **Arcane:** its disruption is split by the wards it meets. A dispel takes one ward for each cushion's worth of Arcane, the oldest first, and only what is left of it drains the others.
- **One caster runs out:** only their wards drop. Everybody else's carry on, and pay the whole of it again.

Your own new ward still replaces your old one, so nothing changes for a wizard alone. A double tap of Shield takes back the ward you gave a friend; on yourself it ends your own first, and the ones friends gave you if you have none.

**Why.** The user: "i don't want a player putting a ward on a friend to cancel their ward, because that could be uncomfortable, like you're greifing someone you want to help, but pure stacking might be too OP?" They proposed the shared drain for two plain Shields: "will give the same 75/25, but concentration drain is shared."

**Trade-offs.** A second caster adds their own Concentration and no more: a burst of about 190 kills through one plain Shield, about 275 through two. The one who gives it has that much less for themselves. A Life ward over a plain Shield is possible for two players and not for one, which the user is "slightly uncomfortable" with, "but its fine for now".

**Rejected.**
- The newest ward wins (how it was): help that takes your defence away.
- Protection that multiplies: two plain Shields would let a sixteenth through.
- Two elemental wards adding their runes: the same outcome as one bigger cast, at a price nobody could work out in a fight.

**Record.** Thread "Design buffing friends in co-op", 2026-12-23. Builds on [wards count every rune](2026-12-23-wards-count-every-rune.md) and changes "you wear one" in [Life in a ward](2026-12-23-life-ward-raises-max-health.md) to one from each caster. Code: `sim/src/wards.ts`.
