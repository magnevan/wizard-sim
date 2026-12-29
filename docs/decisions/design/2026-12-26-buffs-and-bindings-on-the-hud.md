---
status: accepted
date: 2026-12-26
topic: Menus, UI and onboarding
---
# The HUD shows your buffs with their time, and a click ends any Binding

*Since 2026-12-29 the rings stand in that row too, and a buff of your own shows once: [the screen round your wizard](2026-12-29-the-screen-round-your-wizard.md).*

**Decision.** The buffs you wear (Haste, Regeneration, Opening and the other auras) stand in the row of ward chips, after the wards. They are round, and the rim empties as the time runs out; in the last 3 s it pulses. One a friend gave you has their hat. A click ends that buff alone, whoever gave it.

The Bindings' rings on the right take clicks too. Pointing at one says what it holds, and on whom. A click ends that one thing, wherever it is: a turret, a glyph, the orbitals, an aura on you or a friend, a conjured weapon, a wall, stone armour, a guard. An aura's ring empties with its time, so you can see how long a friend still has yours.

**Why.** The user, from playing: "You should be able to click to dismiss bindings" and "We have an UI to show wards you have on you, but not buffs, we should show both. And for buffs there should be some visual for duration".

**Trade-offs.** A press on a ring belongs to the HUD, as on a ward's chip, so the wizard doesn't walk that way; held down, it is a walk again. A buff you cast on yourself shows twice, as a buff on you and as the Binding it holds. The row shrinks when wards and buffs together are wider than the room it has.

**Left out.** Buffs you gave friends are not in the row: their Binding shows them. The resistance a heal leaves has no fixed time and nothing to end, so it stays a skin on the body. No seconds in figures: the rim says enough at a glance.

**Record.** Thread "Show active buffs on screen", 2026-12-26. The clicks travel like a ward's, as `BIND_CLICK` and `BUFF_CLICK` (`sim/src/input.ts`), and name a thing by its place in the list. Should another thing end in the two ticks a click takes, it can hit the neighbour. Code: `client/src/binding-rings.ts`, `client/src/ward-chips.ts`, `sim/src/structures.ts`.
