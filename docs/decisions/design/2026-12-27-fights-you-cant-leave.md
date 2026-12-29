---
status: accepted
date: 2026-12-27
topic: Enemies
---
# Some fights in the wilds can't be left to regenerate

**Decision.** Two kinds of fight on the generated lands punish walking off, each for its own reason. Ordinary fights keep their retreat.

- **Something to lose: the villager carried off.** A villager lies tied up on the goblins' sledge. As soon as they notice you, one of them drags it away along the road at half your pace, and the others stay to hold you up. Stopping whoever has the rope stops the sledge, until the next goblin runs up and takes it, so you hold that spot. Beat them all and the villager is free and pays you. Let the sledge get 45 u away, or off the end of its stretch of road, and the villager is gone for good.
- **Something that gets worse: the necromancer.** While he stands he never runs out: each call brings one more than the last. He keeps to his place, green light runs from him to each of the dead he holds up, and when he falls every skeleton at the stop falls with him. A dead knight stands by himself and doesn't. It holds in the besieged village; at the old stones he is fought [in three rounds](2026-12-28-the-necromancer-in-three-rounds.md) since 2026-12-28.

**Why.** The user, after an evening on two big lands (chat, 2026-12-26): "The core issue I'm having is that running away to regen is just too powerful." Of ways to stop it: "Objectives you can't just retreat away from (maybe you're trying to save someone/something)", "Enemies that continuously summon so that you have to push forward", "scenarios where you get surrounded". On the five fights offered, of which these are the first two: "they all sound reasonable." On their paintings (chat, 2026-12-27): "the scenario prototypes look good."

**What it costs.** A villager can be lost while you learn how it works. The party getting up after a fall gets the fight back from its start, sledge and all. The necromancer asks for a push through the crowd, which is hard on whoever has little reach; the crowd stops growing at 18, and one more for each friend.

**Rejected.**
- Runes that come back slower while you are chased. The user: "That feels weird."
- Invisible walls or a locked screen: the lands are open, and a wall nobody can see is already one of their faults.
- A shorter Blink: not needed for these two.

**Open.** Whether he is too easy to fell from far off in the village, as he stands still (at the stones [his dead take his wounds](2026-12-28-the-necromancer-in-three-rounds.md)). The third of the five, [a ring of thorns that closes](2026-12-27-a-ring-that-closes.md), the fourth, [a gate you have to hold](2026-12-27-a-gate-you-have-to-hold.md), and the fifth, [a bridge with both ends taken](2026-12-27-a-bridge-with-both-ends-taken.md), have their own records.

**Record.** `game/packages/sim/src/carried.ts` (numbers in `HAUL`), and `Crew.again.binds` in `trip-stops.ts` with `tickBound` and `swell` in `trip.ts`. Tests: `game/packages/sim/test/no-retreat.test.ts`.
