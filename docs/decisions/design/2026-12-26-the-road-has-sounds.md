---
status: accepted
date: 2026-12-26
topic: Sound
---
# The goblins with a job, the camp for the night and the merchant have sounds of their own

**Decision.** What the generated roads added since the voices of the first goblins no longer borrows or keeps silent.

- **The war drum** is struck once with each blow you see (its jump and its wave now keep time with the goblin's arms too), and rips and falls apart when it breaks (it used to die with a goblin's yelp).
- **The goblins with a job:** the fire pot is hoisted, hurled, and smashes before its oil catches; the great crossbow's rope tightens as it aims, lets go with a wooden thunk and is winched back; the wheel is heaved, rams and stops blows as wood; the hive is stirred, and the bees are heard round you, sting and scatter. The brute's rider looses his arrow as an archer does.
- **Charge cries on the roads:** goblins shout as they first see you, by the portals' rules: the first one always, then only now and then, never the same cry twice running. Those a drum calls in shout too. Six new cries join the first six.
- **Making camp:** stakes and canvas while the picture is dark, the fire catching, burning and gone to ash by morning, sitting down and getting up, the stew, bells and snares laid, taken up and set off. The bells are the loudest, because they are there to wake you.
- **The merchant's** horse and wagon stir now and then. Coins drop into a purse when a fight leaves them, and across the counter when you buy.
- **The fires** people have lit along the roads crackle, the nearest one at a time.

**Why.** The user wanted spare Astra time spent on sounds these things lacked, and said they could go in as they came: he reviews them afterwards on films and says what to redo (2026-12-26). So none of these has been heard by him yet.

**Trade-off.** Bees sound for as long as they fly, so only the two nearest swarms are heard, softly.

**How.** `job-sounds.ts` and `camp-sounds.ts` watch the sim's state, `enemy-voices.ts` has the blows, `cries.ts` the cries; all in `game/packages/client/src/audio/`. To take a group out again, drop its watcher from `director.ts` or its kind from `VOICES`. Follows [the enemies' voices](2026-12-26-enemies-have-voices.md).
