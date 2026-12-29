---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# A rune has a baseline, the form multiplies it

**Decision.** A cast spell's damage is its elements' damage times one number for the form. A plain rune does 10. Lightning and Earth sit on it; Fire does 6 and burns for as much again and more, the biggest in all; Arcane 9, Cold 5, Water 4; Ice, which is two runes, 24 (`DAMAGE` in `config.ts`). The forms (`SHAPES`): ring 2, delayed blast 1.8, burst and strike 1.6, a tapped rock 1.4, a fully charged one 3.2. A form's number counts for the whole spell, mixed-in runes and effects included.

- **Arcane rings charge:** 0.9 tapped, 3 fully charged (2.4 as a burst; both [lowered on 2026-12-29](2026-12-29-arcane-bursts-near-the-others.md)), over 0.6 × √n s.
- **A fully charged plain rock splashes** whoever stands within about 1.5 u of the body it strikes (or of where it breaks) for 40 % of the hit. Only the body it struck can be knocked down.
- **Ice pierces and shatters:** a shard goes through to one more body at 60 %, and an Ice spell breaks a frozen body for double.
- **A scald is steam's burn:** 0.95 of what the Fire would burn, steam and no flames on the body. Cold stops it, Water doesn't.
- **Bursts reach 8 u at most,** however many runes are in them. Heals aren't capped.
- **Weapons, guards and spells on yourself keep their old numbers** (`GEAR`). Orbs, auras, ice walls and coated shields [followed the same day](2026-12-23-orbs-and-auras-on-the-baseline.md).

**Why.** The user noticed the flamethrower scaled poorly and asked for one baseline rune, with elements and forms as modifiers on it: "Fire is meant to be the biggest baseline", a thrown rock's extra "should come from the form not the element", and Arcane "more like 10, like lightning, except if its wielded against magic". Standing close pays more than casting from safety, so the ring beats the delayed blast. For the charged rock they asked that "some of the benefit could come from a splash". A tapped Arcane ring near a ring's strength was "op", for half the runes of the others.

**Trade-offs.** Ice's stream does the most damage a second and burns two runes for each Ice. A flaming boulder is the biggest single hit; the user: "Probably yes". The battery gun's spray, a cast spell from a machine, came out 25 % stronger.

**Rejected.** A form's number for the lead element alone: "The rationale for the form strength doesn't go away when you add elements to it." Balancing against enemy health first: spells are judged against each other.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. `packages/sim/test/spell-table.test.ts` holds the table the user reviewed. Four Ice held on one still body does about 300, where the review's table worked it out as 428: many of its shards land round a single target.
