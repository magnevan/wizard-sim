---
status: accepted
date: 2026-12-10
topic: Spell grammar and elements
---
# Rings and bursts carry no Chain or Burst, Ice's included

**Decision.** A ring (Area) or burst (Weapon cast), whatever leads it, gets no Chain from carried Lightning and no Burst from carried Arcane. The extra still adds its damage and status (Shock, Expose), but nothing jumps or explodes past the ring. The Atlas says so on the cell ("No chain: the ring already reaches everything round it"), and the spell compiles with no `chain` or `burst` mod. Other shape changes on rings are unchanged: Water's Push still shoves, Ice's included. Missiles, beams and arcs keep Chain and Burst. Sigil devices are unchanged.

**Ice too.** Ice's rings and bursts were the one place the mod was honoured: each struck body burst or zapped on, per [Ice's area carries](2026-12-05-ice-area-carries.md). The user ended that exception the same day; it has its own record, [Ice rings no longer spread](2026-12-10-ice-rings-no-spread.md).

**Why.** The user, 2026-12-10, on [#69](https://github.com/magnevan/wizard-sim/issues/69) (rings and bursts compiled a Burst or Chain their hits ignored): "maybe it shouldn't burst or chain, because they're already AOE effects that would then scale with the square of enemies if they burst on top." Outside Ice, nothing changes for the player, because those mods were never honoured. What changes is that the Atlas no longer promises them.

**Rejected.** Making every ring and burst honour the mod, as Ice's did, which brings the square scaling. Letting a lower shape element (Water's Push) take over when Chain or Burst drops out: a change of play nobody asked for.

**Record.** [#69](https://github.com/magnevan/wizard-sim/issues/69); `tools/spell-atlas/rules-c.js` (and `rules-d.js`) `noShape`; test `game/packages/sim/test/carried-shapes.test.ts`.
