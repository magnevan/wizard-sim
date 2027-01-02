---
status: proposed
date: 2027-01-02
topic: World, map and story
---
# A signpost says where the roads go

**Decision.** Stand within 5 u of a signpost on a wide land and its words come up, as a person's would: each way that leads from it and the one or two nearest places that way. "North, the bridge and the town. East, the village. West, the road out." It names only places that people go to: villages, the town, the bridge, the mine, the fort, the lake, the old stones, the old gate, the farm. Two villages are told apart by where they lie. The road out of the land is named only on a way that leads to no place. A sign never knows where goblins are.

**Why.** A fresh player went up to one at a fork to learn the way: "The signpost has no words, a letdown: that is the one place I would expect names" (#1147). Of the 482 signposts on 46 lands none had words; now all do.

**Rejected.**
- *Words painted on the boards:* they can't be read from the game's camera.
- *Names made up for the villages:* nothing else uses them, neither the map nor the villagers. Worth doing everywhere at once or not at all.
- *Pointing out the trouble:* finding that is what the villagers are for.

**Record.** `game/packages/client/src/signposts.ts`. It is worked out from the land's own roads, so lands that are already dealt have it too, and nothing of it is in the sim.
