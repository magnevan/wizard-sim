---
status: accepted
date: 2026-12-10
topic: Spell grammar and elements
---
# Rings and bursts carry no Chain or Burst, except Ice's

**Decision.** A ring (Area) or burst (Weapon cast) led by any element but Ice gets no Chain from carried Lightning and no Burst from carried Arcane: the extra still adds its damage and status (Shock, Expose), but nothing jumps or explodes past the ring. The Atlas says so on the cell ("No chain: the ring already reaches everything round it"), and the spell compiles with no `chain` or `burst` mod. Other shape changes on rings are unchanged (Water's Push still shoves). Missiles, beams and arcs keep Chain and Burst; Sigil devices are unchanged.

**Ice is the exception, kept as it was.** An Ice ring or burst carrying Arcane still bursts round every body it strikes, and carrying Lightning still zaps on to the nearest other body, per [Ice's area carries](2026-12-05-ice-area-carries.md). That is exactly the square-of-the-crowd scaling the user names below, so whether Ice should lose it too is an open question for the user; it was left alone because the issue names Ice as the exception and that record is the user's.

**Why.** The user, 2026-12-10, on [#69](https://github.com/magnevan/wizard-sim/issues/69) (rings and bursts compiled a Burst or Chain their hits ignored): "maybe it shouldn't burst or chain, because they're already AOE effects that would then scale with the square of enemies if they burst on top." Nothing changes for the player outside Ice: those mods were never honoured. What changes is that the Atlas no longer promises them.

**Rejected.** Making every ring and burst honour the mod, as Ice's do (the square scaling). Letting a lower shape element (Water's Push) take over when Chain or Burst drops out: a change of play nobody asked for.

**Record.** [#69](https://github.com/magnevan/wizard-sim/issues/69); `tools/spell-atlas/rules-c.js` (and `rules-d.js`) `noShape`; test `game/packages/sim/test/carried-shapes.test.ts`.
