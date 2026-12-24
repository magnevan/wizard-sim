---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# Three goblins run ahead from the west road to the armillary, over cracks that glow

**Context.** In the [cold playtest of the opening's last stretch](https://github.com/magnevan/wizard-sim/pull/793) a new player lost about 45 s between the bend and the court ([#790](https://github.com/magnevan/wizard-sim/issues/790)): no light, voice or arrow said where to go, and a broad stair led them down to an empty pier. What they did follow at first was a violet light at the west gate's stair. It was ours, put there with [the lamps that go out](2026-12-24-the-wagons-and-the-bend.md), and it stopped at the foot of the stair, so they took it for nothing but shade. What found the way in the end was enemies.

**Decision** (the opening's lead, on the user's go-ahead for these stops).

- **Three goblins** stand on the terrace above the west gate's stair once the bend is won. They see you and run at once, faster than a wizard walks, and don't stop before the first waiting place whatever you do. They wait there and look back until whoever is last has come up, or the first is within 8 u, and run on to the next. Along the arcade those places are behind its benches and trees; over the open court there is no cover, so they keep farther off. If one of them is hit or killed where they wait, they run on at once; a goblin that burns sends them on once, not past every place. They hit nobody.
- **They belong to the court's fight.** As the party first sees the hanging ring they count as three who came out of the near portal, so that portal lets nobody else through until there is room. They run round behind the machine during that look and attack once it is over. Killed on the way, they are simply gone.
- **Violet cracks** in the paving lie along the same road: few and thin on the terrace, more and brighter towards the court, with a slow light running through them that way. They go as the ring is mended.
- **The violet light at the west gate is gone.** Violet on the ground now only means wild magic, and it leads all the way.

**Changed the same day** ([#807](https://github.com/magnevan/wizard-sim/issues/807)). At first they kept 8 to 12 u ahead of whoever was last. A new player stopped at the terrace's edge, and so did they: three standing targets, shot before they had shown anybody the way. Now only a shot at running goblins gets them early, and that one is earned.

**Trade-offs.** Behind cover they are now and then out of sight for a moment; the cracks lead on, and the arrows at the screen's edge still point at them. Rings and lightning that jumps still reach behind a bench. Down the stair the runes' panel hides whatever is more than about 9 u below a wizard, so there it is the arrows and the cracks that lead. A wizard far behind the others sees them later than the first one does, but has a friend to follow. The blue-violet of a building's shade comes from the whole game's golden light and stays.

**Checked by** `game/packages/sim/test/runners.test.ts`: alone, and with up to three friends strung out behind, somebody always has them within 18 u, from the terrace to the round steps in about 28 s; a wizard who stops and casts at them; and that nothing thrown from the way behind gets to where they wait along the arcade. Play it from `?at=bend`; stills with `game/scripts/haul-shots.mjs <dir> way <ticks>`.

**Record.** [The opening thread](../../threads/opening.md), [the ring off its track](2026-12-24-the-ring-off-its-track.md).
