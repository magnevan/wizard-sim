---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Big ones join the ring, with charges that turn after you, as a trial

**Decision.** For the user to try, off in the normal game: the trial rule **Big ones join in** in the fights room. It is [small ones surround you](2027-01-01-goblins-who-surround-you.md), and:

- **Dead knights and cult bruisers come at you from different sides** while you walk: each makes for a place of its own 2.5 u off (`hunt.big`), and charges on its way there. At one who stands they come straight in.
- **Their charge only helps them** (`hunt.bend`). They keep coming while they get ready, aim at where you are and not at a guess ahead of you, turn up to 25 degrees a second after you as they run, and go on after you at once when they are past you. So a charge you step out of leaves them open no longer. Today they stand still, aim ahead of you and run the whole line.
- **A charge hurts half as much**, 13 from a knight and 7 from a bruiser, since it now mostly strikes.

**Why.** The user (chat, 2027-01-01), on the test page with dots: "The charges the bruisers/dead knights do now just looks wrong. I can see that they're trying to predict the players location, but it looks a bit chaotic [...] And because they stand still for a bit, telegraph where they're going and then get forced to charge the full distance it feels like they get punished by their own charge sometimes. The leaping skeletons look more correct [...] it looks like the leap purely helps them." On difficulty: "I think it's probably better that we push this way, and then rather nerf in other ways after." On the page with the new charge: "It looks about right in the artifact now. It's definitely very hard to keep them away now by running, and i frequently get stuck. Might need to see it in game now to see how it works with the tools available".

**How sharply a charge turns.** A runner on the test page who steps off marked lines but doesn't time it (`game/tools/chase/try.mjs`, 16 runs, 16 goblins and the big ones). Charges in 10 s, and how many struck:

| Turns, degrees a second | Two knights | Four bruisers |
|---|---|---|
| Today's charge | 1.9, 0.2 | 3.7, 0.2 |
| 1 | 2.1, 1.0 | 3.6, 1.4 |
| 25 (chosen) | 2.2, 1.5 | 4.2, 1.7 |
| 60 | 1.9, 1.6 | 3.3, 1.6 |
| 100 | 1.6, 1.3 | 4.0, 2.8 |

Most of the change comes from coming on and aiming at you; how sharply they turn matters less.

The runner's big ones ran 6 u/s, as on the page; you walk 5.5.

**With spells** the scripted wizard at the user's level (`game/tools/wizard`, 16 tries each) won of *Bones all round* and *Two knights and their bows*:

| | Bones all round | Two knights | Both |
|---|---|---|---|
| Today | 12 | 13 | 25 of 32 |
| Small ones surround you | 12 | 15 | 27 |
| and the new charge, nothing else | 8 | 3 | 11 |
| and places round you | 6 | 3 | 9 |
| and half the damage (chosen) | 11 | 8 | 19 |
| or a charge every 5 to 6 s instead of 2 to 3 | 8 | 9 | 17 |
| half the damage, running 5 u/s | 6 | 4 | 10 |
| half the damage, running 6 u/s | 3 | 0 | 3 |

**Rejected.**
- *Big ones who run 6 u/s*, as on the test page: nobody gets away from them, and the scripted wizard hardly wins.
- *Skeletons who run faster than goblins:* at 7.5 u/s instead of 6 the same runner lost 289 health in 10 s in a mixed group instead of 271, at 9 it lost 358. The user: "Skeletons have the leap that already feels a bit different right?"
- *Places that big ones keep also round one who stands:* 2.5 u off they were too near to charge and too far to strike, and stood there.
- *A job for each kind in a mixed crowd* (skeletons go ahead of you, goblins fill the ring, big ones take the widest way out): the harm was the same as from one shared pool, and nobody stood where their job was, since skeletons were slower than goblins.
- *Skeletons who leap into your way instead of at you:* on their own they struck a fifth to half as often, and in a mixed crowd 25 to 40 % fewer of all charges did, for no more harm.
- *Big ones who charge from twice as far:* it changed little.

**Record.** `bends` and `bend` in `game/packages/sim/src/enemies.ts`, `standOff` in `roles.ts`, `big-surround` in `game/packages/client/src/trial-rules.ts`. The gang's chief charges the same way and follows the same knobs; boars keep theirs.
