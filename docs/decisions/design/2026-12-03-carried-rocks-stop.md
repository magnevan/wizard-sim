---
status: accepted
date: 2026-12-03
topic: Spell grammar and elements
---
# A carried rock stops on the first body, even fully charged

**Decision.** A fully charged Earth rock carrying an element (the Fireball, the Mud ball, the Frost, Arcane and Steam boulders: every missile that [splashes](2026-12-03-missile-speed-and-splash.md)) no longer pierces. It stops on the first body it hits and its three-ring blast goes off there. The plain rock still pierces on a full charge, and so do the Ice volley's shards. Code: `effects.ts` `fireSpell`'s missile case (`!splashes(w, m)`).

**Why.** A pierced rock flew on through the group and splashed behind it, so the blast centred on empty ground past the enemies it was charged for. The user, asked on round `combo-18`: "I'd say yes too, pierce is for ice". Piercing is Ice's (the Shard stream, the Ice bow's lance, the Ice volley); a carried rock's payoff is its blast.

**Rejected.** Letting the rock pierce and dropping the splash on each body it passes (several blasts from one rock, too strong and hard to read); placing the blast at the first body while the rock flies on (the blast and the rock disagree about where it hit).

**Costs accepted.** A full charge on a carried rock now buys only size (the hit's scale and the blast's rings), not reach through a line. Lining up enemies stops paying for carried rocks; the plain rock keeps that role.

**Open.** Whether the plain rock should keep its pierce at all: the user's "pierce is for ice" may mean Earth shouldn't pierce. It stays until the user says.

**Record.** [Thread](../../threads/spell-effects-3d.md), Missiles step 6.
