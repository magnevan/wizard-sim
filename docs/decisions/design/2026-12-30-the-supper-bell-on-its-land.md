---
status: proposed
date: 2026-12-30
topic: World, map and story
---
# Three slow knocks bring the troll anywhere in the pass

**Decision, to try.** A wide land in the mountain pass dealt the trouble "bell" is about an old chain that lies across the pass from arch to arch, and the troll it calls. Gunvor fed him every Thursday, three slow knocks on the chain and a pot carried up. She broke her leg, and now the Cook's goblins knock, and he breaks whatever they point him at. How it is played on the land is ours. It is told by people met on the way, as [the long furrow](2026-12-29-the-long-furrow.md) is.

1. **The same rule everywhere.** By nearly every place stands an arch with a link hung free and a hammer beside it, as in [the last fight](2026-12-30-the-troll-comes-to-a-knock.md). Stand by the hammer for two seconds and he comes for whatever stands there, goblins and you alike. Goblins knock too, fast. Spells never ring it.
2. **You can feed him.** Four goblins are off with his pot. Take it back, knock at his hollow and keep them off it for 26 seconds in all, until he is full. After that he comes to no goblin's knock, only to a slow one, and the last fight is the one with a troll who has eaten: he sits down in the gateway. Half of what he has eaten counts if they get the pot away from him.
3. **Every place asks one thing.**
   - Kaja's house, first: her quilt is tied round the link so that it can't ring. Two goblins pull at it. Stop them, or he comes.
   - The sledge: all the goats in the pass, going uphill to the Cook.
   - The bridge: an arch beyond either end. Whoever knocks is always across it.
   - The village: he is beating on the storehouse wall, and goblins carry out the cheese. Knock across the green, and run.
   - The last full fold: goblins from two sides, for as long as one of them drums.
   - The fleece yard: the goblins have wrapped this link themselves. Any spell strips it. The fleeces they hide behind burn.
   - The runaways: goblins who fled the Cook, dug in with a bolt cart that points uphill.
   - The watchmen's graves: two dead men. When one falls the other knocks him up again, four times. Both have to lie there. Their stones say what the knocks meant: one for snow, two for lost, three for supper, four for them.
4. **Any order.** If everybody leaves the Cook, his round and his wounds stay.
5. **The end.** Three slow knocks from the village. The troll lies by the washtub with the goats against him, washing hangs from the arch, Anders feeds him and Gunvor corrects him. The goblins of the fold and the fleece yard pack up and ask whether they smell. The runaways don't believe that the Cook is beaten, and nobody has told the watchmen.

**Why.** One rule learned at the first house is used in nine ways, and a party that knows it can turn any fight round, at a price: he hits them too. Feeding him is a choice with a consequence that is seen standing in the last fight, without a counter on the screen.

**Changed from the draft.** Solveig is called Sigurd here, since the body that fits the line is a man's.

**Rejected.**
- The troll walking the land by himself: he would arrive where nobody has asked anything of him, and a knock would mean less.
- A supper that starts from nothing each time it is broken off: a wizard alone never finished it.
- A troll who goes round what he doesn't fit through: some ways are laid for smaller feet, and he stood still between two rocks. He squeezes past.

**Trade-off.** A knock takes two seconds of standing still with goblins about, and he doesn't take sides, so it is easy to call him and be sorry. An exhausted party (tiredness halves how fast runes come back) doesn't beat the Cook: it takes a night's sleep first, and nothing says so.

**Record.** People, lines and stops: `game/packages/sim/src/bell-tale.ts`. Knocks, pot, quilt, graves, the Cook on the land: `bell-land.ts` (`BELL_LAND`). Where it lies: `tools/wilds/bell-land.mjs` ([how](../code/2026-12-30-the-bells-chain-is-laid-from-arch-to-arch.md)). Drawn: `client/src/view3d/bell-land.ts`, `bell-place.ts`, `bell-people.ts`. Tests: `bell-land.test.ts`, and the scripted walk `bell-land-walk.ts`.
