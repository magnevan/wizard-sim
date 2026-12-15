---
status: accepted
date: 2026-12-15
topic: Weapons and guards
---
# The Ice bow's Special is Hail

**Decision.** Hail replaces the Splinter shot as the Ice bow's Special (Shift+RMB, 2 uses). The bow lobs one arrow high at the cursor, up to `ARMS.hailRange` (9 u) away. Where it will land, a circle of `ARMS.hailRadius` (1.6 u) shows for `ARMS.hailFuse` (0.5 s): a ring of rime crystals round the rim and a frost bloom inside, the telegraph everyone sees. Then icicles rain on it for `ARMS.hailFall` (0.4 s) in `ARMS.hailPulses` (4) pulses, hitting everyone inside, friends too (pillar 3). The whole fall is `ARMS.hailScale` (0.45) of a spell's payload, set so spamming it gives 13.6 damage a second. That is a little under the bow's Strike (14.4) and about two thirds of the Shard stream (21.2): the cheap option still. It started at the Splinter shot's 0.8, which gave 24.2, above the spell. In the sim it is `ZONE.hail` (`game/packages/sim/src/zones.ts`); the lob, circle and icicles are drawn from the move event (`view3d/fx/weapons.ts` `hail`).

**Why.** Magne, 2026-12-15, on the bow's Special ("I'm not sure where to go with the bow special. Can you suggest some abilities?"): picked Hail from four options. It gives the bow aimed area damage at range, and its circle is a telegraph a partner can read and step out of. It copies no other weapon's Special: not the javelin's pin, the whip's chain or the Spike kite's caltrops. The Splinter shot drew fragments the sim never had.

**Rejected.** The Shatter shot made real (a heavier arrow that bursts into real short-range shards). The Rimed arrow trap (an arrow stuck in the floor that springs on whoever walks by). Ricochet (an arrow that bounces between targets). The fake fragments: removed with the Splinter shot.

**Record.** Round `arms-6`, item `hail`, on the Spell Effects Review page; tests in `game/packages/sim/test/arms.test.ts` ("Hail"); numbers in `game/tools/weapon-dps-report.json` (the bow is now in the harness).
