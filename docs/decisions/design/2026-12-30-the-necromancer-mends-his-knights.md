---
status: accepted
date: 2026-12-30
topic: Enemies
---
# The necromancer mends his knights with a beam, and casts for himself at the end

**Decision.** At the old stones ([three rounds](2026-12-28-the-necromancer-in-three-rounds.md)):

- **Knights.** Two alone, one more for each friend, and up to two more for a party whose road went well (it was three). The step a fight grows by after an easy one fits light enemies; for these it counts two thirds.
- **Mending in the fight.** While knights stand he lifts his lantern now and then, says "You're coming apart, sir. Hold still.", and holds a beam of Life on the one who is hurt worst: about 70 health in 3.5 s, then at least 5 s of rest. Arcane on him breaks it off, and he takes it up again 9 s after he has stopped reeling at the soonest, and the slab he stands behind stops it.
- **Mending when you leave.** The round is whole again only after ten seconds with every wizard more than 40 u from him and none of his dead within 14 u of one. It was six seconds at 26 u, whoever was after you.
- **Everybody.** The last round comes in two lots: the second, with a knight before it, as the first is nearly down.
- **Alone.** He leaves his place, comes after you and casts Fire and Cold out of his lantern in turn. A light hit doesn't break a spell of his off, and only Arcane keeps him reeling. He has half as much health again.

**Why.** The user, after playing it alone (2026-12-30): "The heals the necromancer keeps putting down are brutal. It was very hard getting enough DPS down while staying alive. The last 2 phases after that was pretty trivial." Their recording shows five knights, then four, then three, mended to the full 15 times: 5,897 health back against about 9,300 dealt. A knight was within 9 u of them every time, so what was meant for a party that walks off hit one who was kiting. Later: "I think 5 knights would've been easily doable if they didn't heal back up. I was trying to figure out the mechanic, and it forced me to think more about bursting them down", and on mending in the fight: "It wouldn't be crazy that the necromancer was able to mend them somewhat. Would reduce the power of kiting a bit." On fights that grow with the player's skill: a good idea, which "can fail if it doesn't take to account the relative difficulty of fights".

**Measured.** The scripted wizard `person`, alone, on the land of the recording, at full growth: 0 of 8 fights won by the old rules, with up to 5,700 health mended; by the new ones 3 of 6, with 30 to 225. With no growth or one step, 11 of 12. In a pair at full growth, 6 of 6. In his last stand he takes about 35 health from one who stands still and next to none from one who keeps moving.

**What it costs.** His beam is one more thing to watch in a crowded round, and nothing says that Arcane breaks it but the violet ring once somebody has tried.

**Rejected.**
- No mending in the fight: then leading the knights round and round is the safe answer, and the burst the user liked thinking about is not asked for.
- Always two knights: a party that has done well gets less than it can take.
- Five knights at full growth: with the beam that is lost more often than the four, and four take as long.

**Record.** `Stop.warded` in `game/packages/sim/src/trip-stops.ts`; `MENDS`, `STANDS`, `tickWarded` and `lastStand` in `trip.ts`; `EnemyRules.casts` in `mode.ts`; his poses in `client/src/view3d/caster-look.ts` (`lanternPose`). Tests: `game/packages/sim/test/no-retreat.test.ts`. Stills: `?shot=<land>:necromancer-mends`, `-fire`, `-cold`.
