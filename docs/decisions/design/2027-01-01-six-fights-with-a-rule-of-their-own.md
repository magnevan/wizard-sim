---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [powder-runners, bone-callers, hold-the-stone, closing-hedge, runes-on-the-ground, volleys, stone-under-fire, kegs-and-bones, empty-in-the-ring]
fights-line: Six new fights with a rule of their own, and three hard ones with two such rules at once
---
# Six fights, each with one rule of its own

**Decision.** A round of six fights to rate, each about one rule that no other fight has. The rules are trials: nothing outside these six changes. The player reads the rule on the card before the fight, and under its name while it goes on.

| Fight | Its rule | Why circling and bursting the ball isn't enough |
| --- | --- | --- |
| Powder runners | Some goblins carry a lit keg and run faster than a wizard walks. Killed, or close to you, the keg goes off, on goblins too. | Distance doesn't hold them. Shot in the crowd they are your bomb. |
| Two callers | Two necromancers far apart call the dead up again where they fell. With the last caller gone, all their dead drop. | Beating the nearest never ends, and there is nobody to clean up afterwards. |
| Hold the stone | Stand near a stone for 30 s in all and it beats everybody. They never stop coming. Your runes come back twice as fast there. | Running away wins nothing. |
| The closing hedge | A ring of thorns closes in until its shaman falls. You can burn a way through for a while; enemies can't break it. | The room to run in gets smaller. |
| Runes where they fall | Runes hardly come back by themselves. Whoever falls leaves some on the ground for 12 s. | You have to go where they fell. |
| Volleys | The archers shoot together, high up, at marked ground: across your way, round you, or on you. | Running on in the same curve takes you into the marks. |

**Why.** The user beat the fights in rising steps by movement: "all of these just had fixed solvable strategies, so adding just more enemies didn't really help difficulty just made it more tedious" (chat, 2026-12-31). They want "a variety of kinds of challenges", and picked "Leave spells alone, change the fights" (card, 2026-12-31). So each fight changes what it is about, with few enemies, and no spell is weaker or stronger than elsewhere. For this round they asked to try "new enemies or new mechanics for them or maybe changing play mechanics" (chat, 2027-01-01).

**What was measured.** The scripted wizard at the player's level, 32 tries each, on the fights as they stand: it knows where the rule wants it to be, not how to play it well. It loses more than the player does.

| Fight | Won of 32 | Health bars lost | Seconds (middle) | A wizard who only circles loses in 10 s |
| --- | --- | --- | --- | --- |
| Powder runners | 22 | 1.3 | 43 | 0.65 |
| Two callers | 24 | 1.4 | 66 | 0.57 |
| Hold the stone | 23 | 1.3 | 53 | 0.41 |
| The closing hedge | 26 | 0.8 | 41 | 0.98 |
| Runes where they fall | 32 | 0.6 | 97 | 0.46 |
| Volleys | 31 | 0.7 | 57 | 1.01 |

The fights rated 1 for fun cost a circling wizard 0.3 to 0.45, those rated 4 cost 0.6 to 1. Hold the stone and Runes where they fall are at the low end, but circling doesn't win either of them: one needs you at the stone, the other leaves you without runes. None of this measures fun.

**Two rules at once.** A second round of three hard fights puts two of these rules together, each pair pulling in two directions. The user asked to "find the boundary between difficult and unbeatable" (chat, 2026-12-31), and more enemies had only made fights longer.

| Fight | The pull | Won of 32 | Health bars lost | Circling loses in 10 s |
| --- | --- | --- | --- | --- |
| Empty hands in the ring | Hedge and runes: less room, but the crowd is where your runes are | 22 | 1.1 | 1.75 |
| The stone under fire | Stone and volleys: one wants you to stay, the other to leave | 15 | 1.4 | 1.06 |
| Kegs and bones | Kegs and callers: time among the dead is what the kegs punish | 8 | 1.7 | 0.73 |

The script at the expert level won 2 of 8 of a slightly harder Kegs and bones, so winning it takes more than quick hands.

**What it costs.** Each rule has to be read before the fight. On the roads there is no such card, so a rule that is kept must be clear from what it looks like.

**Rejected.**
- More enemies: tedious, in the user's words.
- A dead knight among those who get up again, and one among those who leave runes: the script won 1 of 12 and 6 of 11 (with more enemies than now), and most of the harm was the knight's.
- A keg goblin one has to chase: they come at you, so the choice is when to shoot and who is beside it.
- Marks that follow you: dodging shouldn't be what the whole fight is about.

**Open.** Which of the six are fun, and then whether that rule belongs to an enemy on the roads (the kegs and the callers could) or only to a place (the stone, the hedge).

**Record.** `game/packages/sim/src/twists.ts` (`TWIST` has the numbers), `game/packages/client/src/view3d/twists.ts`, `game/packages/sim/src/challenges/rules-1.ts`, `rules-2.ts` beside it.
