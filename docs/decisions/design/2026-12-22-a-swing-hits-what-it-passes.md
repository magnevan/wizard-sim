---
status: accepted
date: 2026-12-22
topic: Weapons and guards
---
# A swing hits what the sword passes over

**Decision.** A swung blade (the plain blade's Strike and Heavy, the flame sword's Strike) that finds no enemy where you aimed still hits one the drawn blade passes over: the one nearest your aim, up to 70 degrees to either side and a hair past its reach.

- **One, not all.** When the aim itself finds an enemy, nothing changes. A pair still takes a Sweep, which is what the yard teaches ([the plain blade's own numbers](2026-12-21-plain-blade-row.md)).
- **Not through walls.** Somebody you didn't aim at is safe behind one.
- **Never a friend.** You can still hit a friend you swing at; you can't catch one by being near.
- **Other weapons** stay as they were: the spear and trident thrust, the maul slams and the whip lashes along the aim, which is where they hit.

**Why.** The user, 2026-12-22: "I feel like the hit should be pretty liberal, like if you technically missed your target, but visually the sword swung over one, it should still hit". Measured frame by frame in the game, the blade's tip goes from about 60 degrees on one side to 70 on the other, 1.6 to 1.75 u out. The plain blade's hit was 23 degrees to a side, the sword's 54.

**Trade-off.** Aim matters less with a sword in a crowd's edge. That is what was asked for, and the aim still picks who.

**Rejected.** Widening the hit itself to the drawn swing: one Strike would fell both of a pair, and the Sweep would have no job.

**How.** `passedOver` in `game/packages/sim/src/blows.ts`; numbers: `ARMS.swingHalf` and `ARMS.swingSlack` in [config.ts](../../../game/packages/sim/src/config.ts). In the sim, so a partner sees the same hit.
