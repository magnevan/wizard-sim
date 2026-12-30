---
status: proposed
date: 2026-12-30
topic: Enemies
---
# The troll comes to a knock and hits whoever stands there, and the Cook is beaten with him

**Decision.** The last fight of "The supper bell", as a test room (`?room=bell`), in three rounds. The user chose the story, and the bodies (a wild troll, a Cook in a white hat). The rules and numbers below are ours.

- **You learn it by watching.** A goblin hammers on a link of the old chain, the troll comes, and flattens the goblins who stand about there. The hammer beside the next arch is free. Standing beside it for two seconds knocks, three slow times; no button, no text. A shove stops anybody at it, goblins too.
- **The troll takes no side.** It hits what is beside the ringing link: wizards, goblins, walls you have raised, the gate. Then, hungry, it hunts whoever is nearest for eight seconds, or until somebody knocks elsewhere. It can be beaten, but only sulks until the next round. Walls round it hold it for two seconds, then it swats them. Once it has its supper nothing beats it: spells show "Blocked" on it.
- **The gate** stands two visits. The link beside it is wrapped, and any spell at all takes the wrapping off. Spells alone break the gate too, slower.
- **The tower.** The Cook is out of reach, and throws stew. Glass keeps its legs until the shaman falls, or Arcane bursts it for nine seconds. A shaman who is soaked or chilled shivers, and there is no glass while he does. Two broken legs bring it down a storey, and he lies open for six seconds. After two storeys he goes on on foot. The round takes no more than a third of him.
- **The larder is empty.** A hungry troll goes for whoever smells of stew: the Cook, or you for eight seconds after he has hit you. Water washes it off, and the Cook doesn't like that. Only the troll knocks the Cook's lid off in one blow; spells wear it off slowly, and Lightning runs through it. A troll that has eaten sits down in the gateway instead, and the Cook and his last goblins rush blindly under lids: stand before the troll and step aside. He comes to within eleven units before he shakes and runs, so a run is always seen coming. They wait until all have gathered, and only the Cook, or somebody beside him, counts as running into the troll.
- **Clever spots cost.** Blink into the yard early, and stew comes every second and a half. Under the tower, it falls on you. In the larder with the troll, it throws you out. Outside the yard in the last round nobody runs at you, and after six seconds the round starts over.
- **Five pauses:** the gate falls, the larder is empty, the troll takes the ladle, it sits down, the kitchen is closed.
- **He pleads with his whole body.** His face can't change, so before a fed troll the Cook runs out into the open yard, backs away with his hands up, says "Not the ladle. Please?", and the troll takes the ladle out of his hand and sits down facing the yard to lick it.
- **Start over** with everybody down, or everybody away for six seconds. The Cook stays as hurt as he was. With the troll in the gateway everybody starts inside the wall.
- **Few, and each of them seen.** One fire pot and one brute, however many play: with three pots and two brutes most falls came from those, and not from the troll.

**Why.** People had trouble picturing this story's fights, so every rule has to show itself. The troll is the danger and the tool at once: whoever calls it stands where it will hit.

**What it costs.** Two seconds beside a hammer, without moving, is a long time with goblins about; alone it means clearing them first. The two big bodies make the yard crowded for four.

**Rejected.**
- A button to knock: one more thing to explain, and the goblin already shows how it is done.
- One visit for the gate: the round was over in half a minute, and nobody had to deal with the troll it had called.
- The tower rising again whole after each fall: it said that breaking it was no use.

**Record.** `game/packages/sim/src/bell.ts`, `bell-chain.ts`, `bell-troll.ts`, `bell-cook.ts`, `bell-lids.ts`, `bell-room.ts`. Tests: `game/packages/sim/test/bell.test.ts`; measured with `game/tools/bell.probe.ts`.
