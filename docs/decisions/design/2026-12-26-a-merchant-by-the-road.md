---
status: accepted
date: 2026-12-26
topic: Maps and content
---
# A merchant by the road, and fights leave coins

**Decision.** A travelling merchant stands in a clearing off the road with a covered wagon, a horse and a guard, and nothing else round them. Stand by them and press **X** to see the wares; a click buys one into [the party's pack](2026-12-26-one-pack-for-the-party.md) for everybody, and walking away shuts it. The party sets out with 20 coins and every beaten stop leaves 3 more, said in a line at the top right. The wares and prices are `WARES` in `game/packages/sim/src/merchant.ts`; the coins are `ITEMS` and `FIGHT_COINS` in `pack.ts`.

**Why.** A path into the wood now has something at its end you can use, before the night. 20 coins buy four things or so and a fight half of one, so you choose rather than fill up. Coins buy supplies only: they are a first try at rewards and settle nothing about how a wizard grows.

**Rejected.**
- A camp full of crates, chests, stools and a fire (the first pictures): "a bit too much random crap in the camp".
- The game standing still while you shop: online it can't, and here nobody attacks you.
- Haggling, selling and stock that runs out: nothing to sell yet, and the caps already limit you.

**How it is placed.** Any room with the markers `merchant` (where you trade) and `merchant-at` (the wagon's middle) has one; the people and the horse are drawn there by `view3d/townsfolk.ts` and block nothing. On a gamepad you can't buy yet: the wares need a mouse.

**Record.** The user on 2026-12-26: "Plan some inventory screen, one merchant camp maybe"; then "Yes, and fights leave coins"; and on the camp's look "I think is prefer maybe a wagon, a horse and a guard or something like that."
