---
status: accepted
date: 2026-12-29
topic: Spell grammar and elements
fights: [grabber]
---
# Under Bulldoze nothing grabs you or knocks you down

**Decision.** While a wizard wears Bulldoze (Sigil + Earth on yourself or a friend):

- **A grabber can't take them.** One who dashes into them is thrown back and falls over himself. One who already holds them lets go as it goes up.
- **Nothing knocks them down:** Earth spells and blows, a friend's Bulwark parry, and the opening's stone slab, runaway wagons and lamp.
- **A freeze and a stun still stop them,** and a blow still pushes them.

It still shoves aside the enemies they walk into.

**Why.** The user, after an evening in co-op: "Maybe earth+sigil self buff makes you immune from effects like grab?", and on being asked how far it should go: "I think freeze, stun should still work on you. But maybe grab and knockdown won't". The buff holds a Binding for 15 s and until now only shoved enemies aside.

**Trade-off.** A knockdown is stone's, and so is the answer to it; Cold and Lightning keep their hold on you, so wards against them keep their job.

**Rejected.** Everything that stops you (one cast would answer most of what enemies do); grabs alone.

**Code.** `sim/src/auras.ts` `bulldozes`. The [Blink](2026-12-29-a-blink-frees-you-from-a-grab.md) frees you too, without the Binding.
