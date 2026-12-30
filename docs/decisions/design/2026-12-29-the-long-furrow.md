---
status: proposed
date: 2026-12-29
topic: World, map and story
---
# A land you read by the height of its ferns: the long furrow

**Decision, to try.** A wide land dealt the trouble "furrow" is about an ox who follows his stolen bell along the roads, with ferns coming up in his tracks. It is told by people met on the way, as [the taken](2026-12-28-the-taken.md) and [the gang](2026-12-29-the-gang.md) are.

1. **The furrow leads.** A strip of black earth runs from the farm to where he is now. Its ferns are over the roofs at the farm, to the knee nearer him, and gone where he walks. White birds fly over towards him. A party that talks to nobody follows birds and ferns. Tall ones never stand where they would hide the road or a fight from the camera. By Turid at the start a row of them goes in at a house's door and out at its back.
2. **At the start** Turid asks after her ox, brown and quite small. She has trodden the ferns down where she waits, with his halter on a post and his bucket beside her. Jostein, Asta and Eivind each know one more piece of it.
3. **The bell is what matters.** A goblin walks up and down a stretch of road with it, the ox after him, and hands it to a rested one at each end, aloud. It hangs at full size on a pole over his shoulder, above the ferns, so that he is told from the others. Beaten, he drops it, and it is whoever's picks it up first.
4. **With the bell in your hands** the ox follows [you](2026-12-29-lead-the-ox-by-his-bell.md), and the farm has a ring on the map. Goblins with a bolt cart now wait behind a log fence on the road there, and go for whoever carries it. He walks through the fence. The map shows him and the bell from now on, and he wears the yoke all the way.
5. **At the farm [the yoke is fought](2026-12-29-the-fight-for-the-yoke.md)**, in the yard before Turid's barn, with the same bell and the same hook. It wakes once he and a wizard are in the yard with the bell and nobody who ran after them is left there, or 25 s later all the same. Its rules hold only while somebody is there, standing or fallen: walk away and the rest of the land is as it was, with the yoke waiting. The hook takes the bell in the last round and not before; with him still far off it says so. Turid has gone home by then: she calls from the barn, and nobody stands by the road any more. If all of them fall there, the round starts over in the yard.
6. **He sleeps at his own door, and that ends the land's story.** As the yoke breaks the rootwalkers that came to the yard lie down. Once he sleeps the ferns turn brown and sink, those who fought for the bell run, two fields are fields again, the camp packs up, and the last runner sleeps with his feet in the stream. "Well. You're late," says Turid, and to whoever stays by her: "He was small when he left." The last thing she does is hand over the stone, [the item this land gives](2026-12-29-items-from-stories.md): "It's gone quiet, that stone. You have it. I need the bucket." It is given once, to everybody who plays, when somebody stands by her; a party that goes on without coming to her gets it on the way out. The power source, the boars and those who load the cart still fight.
7. **Where it comes from.** The field of Life has shifted. The village's power source overloads on it: green light pours from its ring, a thicket stands round it, and the farms get nothing. At the edge of Turid's land the field broke out of the ground and left a green stone nobody had seen before, which she hung in the ox's yoke. The split earth is there to be found, with barley far too tall round it. Nobody took the stone out of anything.
8. **What woke.** [Rootwalkers](2026-12-29-rootwalkers-lean-to-life.md) stand in yesterday's field and in the village's harvest, and drop pods there. At the power source they run for its arms, lean back on vines from them and pass you by, till you strike one or cast Life. [Hedge boars](2026-12-29-a-boar-that-draws-a-line.md) hold the cabbages, and a great one the wallow, where the ground is wet and no thorns grow. Where goblins cart a field off, two throw from up on the load; burn it under them, or set one of them on fire, and they jump down hurt and run. They are hit where they are seen, up on the cart.
9. **Any order works.** At the farm first there is a quiet yard with an empty hook, no Turid and nobody at the fence. The bell can be had before anything else.

**Why.** The story's reviewers approved it, and it is built on that. The user hasn't seen this one played. The ox alone was tried first, because a beast that gets stuck would be the end of it.

The user, 2026-12-29, on where the stone comes from: "I think there's some scale difference here. The (outdated) term wells refers to larger power sources. But the large event happening in the world involves the fields shifting which causes some power sources to die, some to overload. We can imagine it also involves the creation of new artifacts. The stone hung on the ox could be a new artifact that was created." So every text a player reads says power source, never well.

**What it costs.** It needs a road without bridges from a farm with a yard 44 u wide to a stretch where he can walk up and down, and room for five more places beside it. About half of the lands tried have that; the rest get another trouble.

**Still to be built.** The power source's arms, which nobody can close yet. Farmers who cut the pods in the village's harvest: they crouch there as in any village.

**Rejected.**
- Eight big rootwalkers with pods in the village: twice the bench's middling fight, on the land's middle. Half of them are small ones.
- Three boars beside the great one for one wizard: a hard fight on the bench. The third comes with a friend.
- The stone taken out of the village's power source, whose ring stood empty: power sources are far larger than a stone in a yoke.
- A hook that ends the story when the bell hangs, as it did before the fight was there: with him some 300 u away he was asleep to it all.
- Shouldering his way through a boar's thorns on the road: he stops at them in the yard, and the road is where that is learnt.
- Ferns in the middle of the road at full height: the party walks there.
- The bell lying at the camp: the story's best picture is a goblin who dares not stop walking.
- Keeping the goblins at the log fence there from the start: a party that came to the farm first would beat them, and the road home would be empty.

**Record.** The people, their lines and the stops: `game/packages/sim/src/furrow-tale.ts`. The bell, the load and the hook: `furrow-land.ts` (`LONG_FURROW`; `farmSite` is where the yoke is fought). Where it all lies: `tools/wilds/furrow-land.mjs` ([how](../code/2026-12-29-a-land-laid-round-one-road.md)). The ferns: `client/src/view3d/old-furrow.ts`; the birds: `furrow-birds.ts`; the load on its cart, burnt or not, and the camp's list of shifts: `furrow-things.ts`; who stands on the load and who pulls at the power source: `furrow-fx.ts`. Test: `furrow-land.test.ts`.
