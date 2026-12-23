---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# A wizard wears as many Sigil buffs as their casters have Bindings for

**Decision.** There is no limit of one aura or Haste on a wizard any more. Each one cast, by yourself or a friend, stands beside the others, works on its own, and holds its caster's Binding until it ends.

- **Different buffs** all work at once: a friend's Haste no longer wipes your Regeneration.
- **The same buff twice** is stronger when it costs runes: two Regenerations heal twice as fast, two Fire auras burn twice. Haste costs none, so a second one adds its time after the first and never its speed.
- **Two casters' elements don't mix.** Your Fire and a friend's Mist stay fire and mist. Steam is still one cast of both.
- **Taking them back:** a double tap of Sigil on a friend ends what you gave them. On yourself it ends your own first, and what friends gave you if you have nothing of yours there.
- **Arcane** takes time from every buff on the wizard it hits.

**Why.** The user: "I think for sigil there shouldn't be a limit of one sigil buff. It seems like it should only be limited by your sigil count. That's one mechanism through which you get stronger." On the same one twice: "same buff adding time at least for haste", "For damaging buffs, maybe we can stack intensity".

**Trade-offs.** Casting a buff again before it runs out used to renew it for nothing. Now it takes a second Binding for a while. Everybody's Bindings on one wizard is the strongest thing a team can make, and it leaves them no turrets, glyphs or weapons. Haste stays free of Concentration: "binding a sigil is a pretty big cost already".

**Rejected.** The newest wins (how it was): help that takes something away. Haste twice as fast again: with four players nobody could steer it.

**Record.** Thread "Design buffing friends in co-op", 2026-12-23. The wards' half: [wards from several casters](2026-12-23-wards-from-several-casters.md). Code: `sim/src/auras.ts`.
