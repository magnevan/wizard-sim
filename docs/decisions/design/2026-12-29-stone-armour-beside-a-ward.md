---
status: accepted
date: 2026-12-29
topic: Spell grammar and elements
fights: [shields]
---
# Stone armour stands beside your other ward

**Decision.** Shield + Earth on a wizard (stone armour) and any other ward no longer replace each other. Each caster can keep one of each on a wizard, whichever they cast first. A new ward replaces only the old ward, new armour only the old armour.

How the two share a hit is the rule that already held when two casters gave one each ([wards from several casters](2026-12-23-wards-from-several-casters.md)): the stone meets it first, for free, and what breaks through meets the ward. Arcane passes the stone and meets the ward.

- **Price:** as before for each. The armour holds a Binding and wears out; the ward drains Concentration.
- **Out of Concentration:** the ward goes, the stone stays (without any Life in it).
- **Double-tap Shield** on yourself or a friend takes back both of yours. A click on a ward's chip takes that one alone.

**Why.** The user, after an evening in co-op: "shield+earth should work with wards", and in a report from that game: "I think probably earth+shield should be able to coexist with other wards, since it uses sigil". They cost different things, so having one shouldn't cost you the other.

**Trade-offs.**
- One wizard alone can now wear more protection than before. The armour is 30 HP at one Earth since [the shield nerf](2026-12-28-walls-spread-thin.md), which keeps the sum modest: it breaks in a few blows, and casting it again costs its runes.
- Shield + Earth + Life beside a plain Shield gives one wizard extra health and a general ward at once, which until now took two players. The Life still drains Concentration and the armour still takes a Binding.

**Rejected.** Letting the armour stand beside elemental wards only: a rule to remember, for no reason a player could see.

**Record.** Changes "one from each caster" in [wards from several casters](2026-12-23-wards-from-several-casters.md). Code: `sim/src/wards.ts`.
