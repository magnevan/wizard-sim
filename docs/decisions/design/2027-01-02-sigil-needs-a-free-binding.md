---
status: accepted
date: 2027-01-02
topic: Sigil, devices, the Double
fights: [spells]
fights-line: A Sigil goes only with a free Binding; by the trial rules also to put runes in your weapon
---
# Holding a weapon no longer lets you queue a Sigil with no Binding free

**Decision.** Where the weapon you hold takes no Binding (New combat's weapons, and the other trials of them), Sigil follows one rule: it can be queued with a Binding free or on its way back, and cast with one free. That goes for what holds none as well: runes put into the weapon, and the [floating light](2027-01-02-sigil-alone-throws-a-light.md).

**Why.** Magne, 2027-01-02: "Now that weapons don't bind sigil, we can clear up the ad hoc behavior of letting you queue sigil with a weapon but no free sigil" (project message `cmsg_015LhQh3tCiWgMi5drVsw856UxDcLvd5GhCYLbwBCNtGKY`).

**Trade-off.** With every Binding in use you can't put new runes into your weapon until you let something go and it is back.

**By all rules,** a Sigil that waits grey for its Binding can't be cast before that is back, whatever it is for. Motes, orbitals and turrets that took no new Binding could go early before, though [the queue's own rule](2026-12-27-sigil-queues-while-it-comes-back.md) says they wait.

**Kept by the normal rules.** There a conjured weapon still holds a Binding, so the next one [takes it over at once](2026-12-22-weapon-swap-takes-its-binding.md): with the route's one Binding, going from the plain blade to a Fire blade would else take a dismissal and a wait. This goes when New combat's weapons become the normal ones. Claude's call.

**Record.** `sigilReady` and `stylePays` in `game/packages/sim/src/cast.ts`.
