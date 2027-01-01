---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Charges that turn after you, and skeletons who get there first, as a trial

**Decision.** For the user to try, off in the normal game: the trial rule **Big ones and skeletons join in** in the fights room. It is [small ones surround you](2027-01-01-goblins-who-surround-you.md), and:

- **Dead knights and cult bruisers keep a place round you**, 2.5 u off and apart from each other (`hunt.big`), and charge from there. They run 6 u/s, and you walk 5.5.
- **Their charge only helps them** (`hunt.bend`). They walk on while they get ready, aim at where you are and not at a guess ahead of you, turn up to 25 degrees a second after you as they run, and stop once they are past you. Today they stand still, aim ahead of you and run the whole line.
- **Skeletons run 7.5 u/s**, faster than goblins at 6.4. Today they run 6. They reach you first and hold you up while goblins come round.

**Why.** The user (chat, 2027-01-01), on the test page with dots: "The charges the bruisers/dead knights do now just looks wrong. I can see that they're trying to predict the players location, but it looks a bit chaotic [...] And because they stand still for a bit, telegraph where they're going and then get forced to charge the full distance it feels like they get punished by their own charge sometimes. The leaping skeletons look more correct [...] it looks like the leap purely helps them." On difficulty: "I think it's probably better that we push this way, and then rather nerf in other ways after."

**How sharply a charge turns.** A runner on the test page who steps off marked lines but doesn't time it (`game/tools/chase/try.mjs`, 16 runs, 16 goblins and the big ones). Charges in 10 s, and how many struck:

| Turns, degrees a second | Two knights | Four bruisers |
|---|---|---|
| Today's charge | 1.8, 0.1 | 3.1, 0.1 |
| 1 | 2.1, 1.0 | 3.9, 1.8 |
| 25 (chosen) | 2.1, 1.6 | 4.1, 2.4 |
| 60 | 1.9, 1.7 | 4.2, 3.0 |
| 100 | 1.8, 1.8 | 3.8, 3.3 |

From 60 on nearly all of them strike, whatever you do.

**How fast skeletons run.** The same runner in a mixed group, 20 runs: 255 health lost in 10 s at 6 u/s, 301 at 7.5, 295 at 9.

@@WIZ@@

**Rejected.**
- *A job for each kind in a mixed crowd* (skeletons go ahead of you, goblins fill the ring, big ones take the widest way out): the harm was the same as from one shared pool, and nobody stood where their job was, since skeletons were slower than goblins.
- *Skeletons who leap into your way instead of at you:* on their own they struck a fifth to half as often, and in a mixed crowd 25 to 40 % fewer of all charges did, for no more harm.
- *Big ones who charge from twice as far:* it changed little.

**Record.** `bends` and `bend` in `game/packages/sim/src/enemies.ts`, `standOff` in `roles.ts`, `big-surround` in `game/packages/client/src/trial-rules.ts`. The gang's chief charges the same way and follows the same knobs; boars keep theirs.
