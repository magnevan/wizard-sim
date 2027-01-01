---
status: proposed
date: 2027-01-01
topic: Weapons and guards
fights: [spells, shields]
fights-line: Trial, off: sword and maul take their own runes through the blade, a raised shield stays up while you strike
---
# Runes through the weapon, and a shield you can strike from behind

**Decision.** For the user to try, off in the normal game (the trial "Sword, maul and shield" in the fights room; `FRONT` in `config.ts`). Picked by the user from a card on 2027-01-01: "Sword, maul and Bulwark".

- **Runes of the weapon's own element go through the blade.** Fire with the Flame sword, Earth with the maul: a tap is a longer blow, a hold sends a wave or a fissure. Every other spell is cast as before. It extends the [Flame sword trial](../../explorations/2026-12-27-flame-sword.md) (`?sword=1`).
- **The maul answers brutes.** Earth through it breaks off whatever an enemy is about to do, up close and along the fissure, and throws them to the ground for 1.5 s (`floors`). Without runes it only breaks a goblin's blow.
- **These two weapons cost no Binding, don't slow you and don't run out.** The shield costs a Binding and slows you.
- **A raised shield stays up while you strike or queue runes**, and every kind of shield stops blows from its front (today only the Bulwark and the Spike do). Your back is open. The maul takes both hands, so it has no shield to raise.
- **A beaten shield comes back** after 4 s, half whole (`back`); until then it does nothing. And each enemy a blow of yours lands on mends it by 4 (`mend`). Carried and not raised it does as little as today.

**Why.** Part of a wider aim: more ways to play than keeping away with spells. Today whoever fights with a weapon loses far more than whoever casts, and the shield makes you choose between stopping blows and dealing them.

**What a scripted wizard shows** (health bars lost a fight / fights won, small ones surrounding). Eight packs, six tries each:

| | Lost | Won of 48 |
|---|---|---|
| Sword today | 1.78 | 23 |
| Maul today | 1.66 | 26 |
| Sword by the trial | 1.25 | 36 |
| Sword and Bulwark by the trial | 0.44 | 42 |
| Maul by the trial, smash and fissure | 0.74 | 42 |
| Spells from up close | 0.25 | 47 |
| Keeping away with spells | 0.45 | 43 |

Against two brutes alone, 24 tries each, the maul won none by today's rules and 79 % by the trial; with six goblins beside them none and 63 %. Beside a healer, without friendly fire and with half more enemies, the one in front with a maul lost 0.85 bars in the fight `two-brutes` instead of 4.43, and with sword and Bulwark 1.11 (six tries each).

**What it can't tell.** The script picks its blows by simple rules and is no person; the samples are small. The maul's numbers hang on throwing the fissure at a brute that winds up out of reach: without that it still lost to two brutes. Whether standing in front is fun is for a person to say.

**Tried and dropped.** Runes back for each hit (little effect), Concentration for a blow stopped (small), goblins staggered by any blow as a rule for every weapon (small).

**Also to try: any runes through the weapon** (`FRONT.any`, off also in the trial; on the phone page `game/tools/front`). The weapon then takes the place of your aimed cast: with one in hand there are no beams or bolts, only bursts, wards and placed spells. At 1 every rune makes the same blow, at 2 the strongest element shapes the tapped one (`SHAPED` in `hands.ts`): Cold goes all round you, Lightning jumps on, Arcane is a long thin cut, Water shoves a wide arc, Earth knocks goblins down, Fire reaches further. The user on it: "Maybe... of course we have to playtest to see." It came from their wish that a weapon grows with Concentration, regen and rune count: the trial's plain blows deal 23 a second at every level, runes through the blade 29 to 54. Life keeps its own casts for now. In the game itself the tapped blow is still drawn as the Flame sword's, whatever the rune; only the wave takes its colour.

**And the other way round: runes built into the weapon** (`FRONT.infuse`; the trial "Runes built into the sword" in the fights room, alone or with New combat; "Built in" on the phone page). The sword keeps every rune it was made with. A blow that lands on an enemy spends a share of each and carries them (with `any` at 2, as on the page, shaped by the lead one); an element you can't pay for stays out of that blow, and a blow with none is plain steel. Right click then casts your spells from the hand as ever, so there is no wave, no fissure and no maul that stops a brute. The user's idea, in place of runes that stay locked in the weapon while it's out: locking leaves you the regen, while a blow that spends runes is a cast, so swinging doesn't waste regen. What you give up is changing the mix in the middle of a fight without making a new sword. Damage a second on one enemy, only swinging, at a quarter of a rune a blow:

| Sword made with | 1 rune each, 0.6 regen | 4 runes each, 1.6 regen |
|---|---|---|
| nothing | 11 | 11 |
| one Fire | 20 | 20 |
| four Fire | | 55 |
| Fire, Lightning, Arcane | 22 | 32 |
| no sword, bursts of those three | 13 | 35 |

At 0.15 a blow even four Fire left two fifths of the regen unused; at 0.4 a mix ran dry most of the time early on. By this rule the runes say what a hit does and not which weapon it is: Earth without Fire makes the maul, Life its hands, anything else the sword (`madeInto` in `compile.ts`), so there is no whip, wand or bow in the trial. Each hit is drawn as what it carries, and bare steel as a plain edge. A spin (Sweep) is bare steel for now: it meets bodies one after another, and what it pays for would have to be remembered. The F1 help describes today's weapons (with [heavier hits](2027-01-01-step-in-and-heavier-hits.md) each element has its own sound). Open: four of one element beats a mix by far, and with Arcane in the mix every blow becomes its thin cut.

The strong scripted wizard, held to fighting up close with one rune of each element, in `gang-open`, `on-his-feet` and `two-brutes`, two tries each, stopped at 120 s:

| | Won of 6 | Seconds to win | Health bars lost |
|---|---|---|---|
| Only the sword: Fire, Lightning | 6 | 47 | 0.5 |
| Only the sword: Cold, Lightning | 4 | 49 | 0.4 |
| Only the sword: Fire, Lightning, Arcane | 5 | 33 | 0.6 |
| The Fire and Lightning sword and its spells | 6 | 21 | 0.3 |
| Its spells, no sword | 6 | 25 | 0.2 |

A sword of a single rune was slow: in one try each, with longer pauses between swings, Fire won two of three and Cold and the Earth maul none within 150 s. So swinging alone can win these fights, and a sword beside your spells does about as well as spells alone. Six tries are too few to rank them.

**Later.** In co-op, a raised shield that covers the friend right behind you; the other weapons and shields.
