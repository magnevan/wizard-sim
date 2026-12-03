---
status: accepted
date: 2026-12-03
topic: Spell grammar and elements
---
# No rock pierces: even a full charge stops on the first body

**Decision.** An Earth rock never pierces, however charged: the plain rock and every rock carrying an element (the Fireball, the Mud ball, the Frost, Arcane and Steam boulders) stop on the first body they hit, and a carried one's [three-ring blast](2026-12-03-missile-speed-and-splash.md) goes off there. A full charge still buys the bigger hit, the knockback and the wider blast. Piercing stays with Ice: the Ice volley's shards on a full charge, the Ice bow's lance. Code: `effects.ts` `fireSpell`'s missile case.

**Why.** A pierced carried rock flew on through the group and splashed behind it, so the blast centred on empty ground past the enemies it was charged for. The user, asked on round `combo-18`: "I'd say yes too, pierce is for ice", then for the plain rock: "no pierce for plain rock either".

**Rejected.** Letting the rock pierce and dropping the splash on each body it passes (several blasts from one rock, too strong and hard to read); placing the blast at the first body while the rock flies on (the blast and the rock disagree about where it hit); keeping the plain rock's pierce as Earth's line-breaker (the user: piercing is Ice's).

**Costs accepted.** Lining enemies up no longer pays for any rock. The balance and scaling reports' five-in-a-line crowd numbers for Earth missiles fell with this change.

**Record.** [Thread](../../threads/spell-effects-3d.md), Missiles step 6.
