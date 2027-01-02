---
status: proposed
date: 2027-01-02
topic: World, map and story
fights: [goblin, archer, grabber, shieldbearer, shaman, drummer, beekeeper]
fights-line: At the stops on generated lands, the last light goblin or cultist gives up and runs instead of fighting on
---
# Every stop on a wide land begins and ends with somebody's words

**Decision.** At a stop that no story has words for, one of those who are there says something short as they notice you: what they are doing there, or why you're in their way. Where a dead knight or a necromancer waits by a grave, each has words of his own, so neither strikes without a word, and the map calls the place "somebody at a lone grave" until you know who stands there.

The last light enemy standing (goblins who can run, cultists, pupils) gives up: he shouts something and runs, and the stop is won at that moment. Nobody gives up while more of them are on their way: a goblin who is fetching help, or others who heard the fight. Nor does one who is frozen or held, or too far off to be heard. He doesn't attack, can still be hit, runs by the roads away from you and gets faster, so he can't be kept up with for long, and is gone once he is well away from everybody, or off everybody's screen after 12 s. Big ones, the dead, bolt carts and anybody a story has given a name fight to the end as before.

Soldiers who stood with you, and a villager you freed, say a word when it is quiet. In the villages every other person talks of what you have beaten along the roads. The merchant says once, as you come up to him, where the nearest trouble is, or how quiet it has become, and again only when you have been away. He leaves out places where nobody waits yet.

If the goblins get away with the villager on the sledge, they shout so, the fight pays no coins, and the villages say that he was taken.

On a land whose trouble has no story of its own (a goblin camp, the dead at the old stones, a dig), the trouble is over once the place it comes from is beaten, or all of them where there are two. One village then has the ending: it is ringed on the map until you have been there, and its people say what has changed and give you ten coins and some food. It is one that was at peace all along; where there is none, one that was held, and freed after that it tells of its own rescue first. Whichever you beat first, the ending is told once.

**Why.** Of the fights on 46 wide lands, two thirds began without a word, and most ended with the last goblin falling somewhere at the edge of the screen and nothing more. Players in cold playtests asked why they were fighting a gravekeeper (#1240), and learnt from the map only that a villager was lost (#1161). One rule for the end covers most stops: somebody running away is an end you can see, and it takes away the hunt for the last one.

**Rejected.**
- *A chest or a find at every won stop:* there are finds all over the land already, and a reward box at each fight says nothing of what happened.
- *A line in the middle of the screen when a stop is won:* words belong to somebody who is there.
- *The lines tell of the day after* ("no chopping last night"): they can be heard minutes after the fight, so they say only what is true at once.
- *The last of every kind runs:* a brute or a dead knight who gives up is less of a fight, and the boss of a place should fall there.

**What it costs.** A fight with light goblins is one goblin shorter. Where the last one can't run, the end is still only the coins and the quiet.

**Record.** `game/packages/sim/src/stop-words.ts` has all the words; `lastRuns`, `tickGoing`, `stopWords` and `merchantLine` in `trip.ts`, `PLAIN_AFTER`, `plainTeller` and `newsOf` in `bystanders.ts`. The table of all stops: [events-that-feel-unfinished](../../explorations/2027-01-02-events-that-feel-unfinished.md).
