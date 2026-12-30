---
status: proposed
date: 2026-12-30
topic: World, map and story
---
# A knight you beat goes up the hill, and is there at the end

**Decision, to try.** A wide chalk land dealt the trouble "oath" is about seven sworn knights who shut their dead king in his barrow, and the road-maker who took their gravestones for milestones and gateposts. The story was approved by the user; how it is played on the land is ours. It is told by people met on the way, as [the long furrow](2026-12-29-the-long-furrow.md) is.

1. **Five knights can be won.** A beaten one kneels, thanks you, takes his stone on his back and walks off along the road to the hill, for as long as anybody looks. In [the last fight](2026-12-29-nobody-comes-out.md) he stands beside Yrsa, their captain. One you skipped isn't there, and stands where he stood when it is over: "Then I only need to lose."
2. **Doors you stop stay out of the king's wall.** The levy carry doors to him from the village and along a white path. Every second one of them has a door over his head. As you come near they walk in file up the road with them; they keep them for the first second or two of the fight and then throw them down, and the painted doors lie in the grass for the rest of it. Each of the two places you clear leaves one gap in his ring.
3. **Every place asks one thing.**
   - The cutting, first and beside the start: a knight alone. From afar your spells meet his gravestone ("Closer, please."); close by they reach him. He gets up once more for each friend you have with you. It is meant for a newcomer alone.
   - The bridge: three doors side by side, as wide as the bridge. They fall when somebody is at their back.
   - The sheepfold: two brothers. The one with the door covers the one with the fork, on one side at a time. Beat one and both kneel. He goes round slowly, so that a wizard alone can run round him and has a moment at his brother's back.
   - The goblin camp: they eat at his stone, and he stands among them. He bats their bolts away, at you too. Goblins and knight fight each other: he goes for whoever is nearest, and they leave you for him when he is close. Goblins never get him below 40% of his health, so it is a wizard he kneels to.
   - Steinar's house: the knight counts strokes and lets you win. You need nine alone and two more for each friend, before he has nine; if he is first he starts again.
   - A white path: a rearguard and a cart of forks and doors.
   - The small barrows: while the drummer drums, the dead get up again, twice at most.
   - The village street: the levy, with doors over their heads, and no knight with them.
4. **White paths over the grass** lead from all these places to the one hill, and forks and doors lie along them. On the slope by the way in is a crown cut in the chalk by hand, as twenty u wide, with a sword to either side.
5. **Any order.** The king can be fought first: Yrsa is always there. Before the fight she stands in the gateway of the hollow, the knights in two files with a lane between them, and says how many have come ("Two of us so far, with three more out on the roads."), and then "Go in there, and he comes out." If everybody leaves, his people are taken up and his wounds stay.
6. **The end.** Yrsa sends the dead home, everywhere at once. Ingrid and Aksel walk up and down the village street between two rows of the knights you won, swords raised, the village watching from behind them (with none won only Yrsa is there, and people say other things), and those knights' stones stand on the hill. The goblins pack up. The drummer goes on, because he drums too loudly to hear that it is over. Yrsa says which way the wedding is as soon as she has given the crown, and the map marks it until it has been seen. The dead don't raid a camp any more after that; goblins do.
7. **Yrsa gives the king's crown**, which was already among [the things stories give](2026-12-29-items-from-stories.md): one more Fire, Cold and Lightning rune, each until that element has been used up twice, back when you sleep. Nothing in it was changed. It is modest because it runs out: it helps in one fight a day, and not in every one.

**Why.** The last fight already took a number of knights and doors, so what a party did on the way is seen standing in it, without a counter on the screen. A knight who thanks you for beating him is also the story's question: why would he be glad?

**Added to the draft.** Each person points the way to a place or two after their own line ("Two of them made lovely gateposts. That's east of here, at the sheepfold."). Without it nothing but the map says where the knights stand.

**Simpler than the draft.** The knight in the cutting has no new blow when he gets up again. The cart on the white path stands still, and it is its guard that walks. Nobody runs off with the doors in the village: they throw them down and fight. The robbers in the hollow way are the ones every land has. Ingrid doesn't drive on to the bridge.

**Rejected.**
- The knights following the party: they would fight its small fights for it. They go up alone and are met again.
- A knight won by the king's fight alone: then there is no reason to go anywhere else.
- Drumming dead without end at the small barrows: a wizard alone was worn down four times over in the scripted walk.

**Trade-off.** A party that goes straight to the hill has the hardest version of the last fight, and only Yrsa tells it so, at the last moment.

**After a cold playtest** ([what went wrong](../../explorations/2026-12-30-cold-playtest-the-oath.md)): Yrsa in the gateway, her pointing to the wedding, Ingrid's thanks once the cutting is clear, and the slow brother.

**Record.** People, lines and stops: `game/packages/sim/src/oath-tale.ts`. Knights, bridge, strokes, king on the land: `oath-land.ts` (`OATH_LAND`). Where it lies: `tools/wilds/oath-land.mjs` ([the hollow](../code/2026-12-30-the-oaths-hollow-is-read-from-its-room.md)). Drawn: `client/src/view3d/oath-land.ts`, `oath-people.ts`. Tests: `oath-land.test.ts`, and the scripted walk `oath-land-walk.ts`.
