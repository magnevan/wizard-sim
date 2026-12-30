---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# A test room's fight is laid on a land only while somebody is near

**Context.** The stag's fight was made as a room of its own (`stones-room.ts`). On a land it is one place among twenty, with walls, lamps, wolves and a herd that a party four hundred units away has no use for, and the land has a limited number of bodies.

**Decision.** `withStag(mode, land)` takes what a land says of the stones: whether it has them, whether anybody is near enough, whether the herd is out at this hour, and whether it turns on whoever comes. The room says yes to all four. On a land the walls and bodies are laid when somebody is within `LAMPS.near`, and taken up when everybody has gone; a fight under way starts over from its round. The road (`trip.ts`) sees it as a stop whose phase it reads off the stag's.

**The war's wagon** (`war.ts`, `sledge.ts`) is laid the same way, by a `SledgeSite` that says where its places are and, on a land, how the army there differs (`Army`). What a site leaves out is the test room's. The bodies of the fight are told from the land's own by where they stand, so other goblins near the fort neither hold up a round nor go home with the warlord. On a land nobody counts as gone while one of them is close after them, however far up the hill: a playtest fell back from three shield goblins, and they and the round vanished under it.

**The Landlord's lake** (`lakeside.ts` round `lake.ts` and `landlord.ts`) differs in one way: its water always stands on the land, because the land's road goes through it. Only the fight is laid when somebody is near. The lake's own shapes are all written from the lake's middle, so the room and a land share them, and the ground of both is laid by one file (`tools/wilds/lake-ground.mjs`). What stands there before the end and not after it (the boat on the shore, the tents) is drawn and taken away by the client from the stop's phase, not by the sim.

**The sun cult's pit** (`sun-land.ts`, `sun.ts`) is laid by a `SunSite` in the same way. Here a round that was left doesn't start over: how far it had come and which mirrors stood are kept while nobody is near, and one broken mirror is set up again for whoever comes back. The burnt land round it is the client's, by one point in the land's kit data (`landMelt`): no snow lies and no wild plants grow near it, so the generator doesn't have to cut the ground up for it.

**The dead king's hollow** (`oath-land.ts` round `oath-king.ts`) is laid the same way. His wounds are kept while nobody is near, and which knights stand beside Yrsa is read from what the land remembers when the party comes, so a knight beaten between two visits is there the second time.

**The load order.** `night-camp.ts` and `trip.ts` import each other. A function called while the modules load, as `withLamps` is for the road's mode, must not come from a module that `bystanders.ts` reaches first. So `isDark` is in `day.ts`, which imports nothing of the road.

**The antlers on somebody's head** are the same carried thing as the ones on the ground, `fixed` so that nobody can take them, and moved each tick to the body that wears them. There is one of them in the world, whatever happens to him.

**The stones' pieces** are placed by the generator without the swap a chalk or mountain land makes of its own stone, because the fight draws its ring from the models of `dress.standing-stone` and `dress.lantern-post`, and a client only loads models of pieces that stand on the land.

**Rejected.**
- The ring as pieces of the land: a stone that breaks, or a lamp that goes out, would need the land's scene to change in play.
- A second copy of the fight for the lands: two sets of rules to keep the same.
