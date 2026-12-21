---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Self rings stand twice as far out; the burst stretches further

**Area:** `game/packages/sim/src/config.ts` (`STRUCT.ringRadius`, `ringSegs`, `arcMin`; `SHAPES.imbueFarReach`), `structures.ts` (`castStructure`, `arcShape`), `compile.ts` (`imbueReach`); the burst text in `tools/spell-atlas/rules-d.js`.

## What

Play-test: walls and shields put on yourself stood too close, and a self-aimed AoE had been enlarged while the burst had not.

- `STRUCT.ringRadius` 1.5 to 3: the closed ring (Shield, Earth and Ice on yourself) stands twice as far from you. Why: the ring hugged the wizard.
- `STRUCT.ringSegs` 8 to 16: segments stay about 1.2 u long (they were 1.18), so the larger ring has no gaps and costs two more walls of the 40 a wizard may hold.
- `STRUCT.arcMin` 1.5 to 3: the quick arc is the ring's partial form, so its nearest radius doubles with it. `arcZone` (3) and `arcLen` (3.9) are unchanged; a Place within 3 u still reads as the arc, now standing at 3 u.
- `SHAPES.imbueFarReach` 2 to 3.2: a burst aimed from `imbueStretchTo` (9 u) reaches 1.6 times as far as before, 8 u for a one-rune cone, past the self ring's nova reach (4.2 u). Aimed at `imbueStretchFrom` (2.5 u) or nearer it is unchanged. Earth's line and Lightning's fork stretch by the same factor (14 u and 12.8 u at full stretch).

## Not changed

Sigil orbitals (`orbitRadius` 1.3) and stone armour's slabs (`slabRing`) are things that circle you and strike or block at contact, so doubling them is a combat change; they were left for the designer to call.

## Re-recorded

The survive and survive-long mode-hash trails (`mode-hashes.json`) changed on purpose: bots cast rings and bursts. The golden hash did not.
