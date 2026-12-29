---
status: accepted
date: 2026-12-29
topic: Sound
---
# The land stories have sounds of their own

**Decision.** What the stories of the generated lands added is heard as the thing it is, instead of borrowing a brute's or a drum's sound.

- **The yoke's roots** (the long furrow) punch into the ground, strain as they draw tight and crack when they are cut. Drawing tight is the cue that one can be hit now. At the end the yoke splits and falls.
- **Rootwalkers** are wood and earth: canes that flex, a thud with grit in it, rustling steps, sticks falling apart. The small ones are twigs. Pods drop into the leaves, stir and split.
- **The gang's chief:** his chair comes down with a crash and is heaved up again, his hams land with a thud, and in the end he sits down and sulks. **The antlers** clack to the ground where the shaman falls.

**Why.** The user asked for the stories' sounds to be made by Astra and to go in as fast as it can work (2026-12-29). They go in before he has heard them: "Yes, it can put them in. Sounds have been good so far, so I trust it" (2026-12-29). His taste, plain and normal sounds, was Astra's brief, and a second Astra that was told nothing said what each one sounded like.

**Trade-off.** About a third of the first takes went out, because that listener heard a hum, a stomach or static in them. So the chief still grunts as a brute, his chair makes no sound on the move, the hay has only the fire's own crackle, and a root drawing tight has one take. They wait for better recordings.

**How.** `furrow-sounds.ts`, `job-sounds.ts` and `stag-sounds.ts` watch the sim's state and `enemy-voices.ts` has the walkers, all in `game/packages/client/src/audio/`. Follows [the road has sounds](2026-12-26-the-road-has-sounds.md).
