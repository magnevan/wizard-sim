---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [kegs-while-they-call, the-long-stone, the-bare-stone, runes-on-the-ground, volleys, stone-under-fire]
fights-line: Three new fights that ramp up; newcomers come in out of sight; arrow volleys give 1.8 s of warning instead of 1.3
---
# Fights that ramp up, and newcomers who come in out of sight

**Decision.**
- **Newcomers out of sight.** In a fight that says so (`roams`), a group that comes later begins beside the screen of where the wizards are by then, on open ground with a way to them where there is any near, not at a spot fixed beforehand. The three new fights do, and so do Volleys and Runes where they fall, which had no rating yet.
- **Kegs while they call.** Kegs and bones, but each necromancer who stands sends for a keg every 13 s. Waiting until they run out no longer wins, and bringing one caller down halves them.
- **The long stone.** 60 s of charge instead of 30. It begins as slowly as Hold the stone and then ramps up: kegs, brutes, a dead knight. Runes come back twice as fast at the stone.
- **The bare stone.** 45 s, fewer enemies, and no extra runes.
- **Volleys** mark the ground for 1.8 s before the arrows land, and come every 3.6 s (were 1.3 and 3.1). That goes for The stone under fire too: its one rating was given with the old timing, and the fight's log shows this change after it.

**Why.** The user's ratings of the first rounds (reports of 2027-01-01):
- Kegs and bones: "keg runners just spawned very close to me out of nowhere. They really need to either come from outside the screen, or out of a door". The user had walked towards the spots: 9 of 24 later kegs in four goes began within about 13 u. And "the keg runners probably should have continued coming for longer, because now that I know they end here, I might have a higher win rate by trying to stall".
- Hold the stone: "Probably needs to be a lot longer", "start slowish like this did, and potentially really ramp up". "Just holding the stone without extra power can make the player feel very stretched and tested. Extra power can let them feel more powerful, but it can be balanced with more & harder enemies."
- The stone under fire: "I didn't really have enough time to work around the volleys, so it was mostly luck if they hit or not."

**What was measured.** Two scripted wizards. The one at the player's level leaves the stone far more than the user did (who stood there for all 30 s), so the expert is nearer for the stones.

| Fight | Player's level, won of 16 | Expert, won of 8 | Health bars the expert lost |
| --- | --- | --- | --- |
| Kegs while they call | 4 | 6 | 1.6 |
| The long stone | 0 | 6 | 1.5 |
| The bare stone | 2 | 8 | 0.8 |

(Measured with one brute of The long stone 2 u from where he is now.)

**Rejected.**
- Changing Powder runners, Hold the stone, Kegs and bones and The stone under fire themselves, in who comes and where: a rated fight keeps its layout, or its ratings start over.
- Kegs from a door: these fights are on open ground.
- A dead knight in both of the long stone's last groups: no script at the player's level got near winning, and the last minute was one fight with him.

**Open.** Whether The long stone is fun for its whole length, and whether the kegs should stop for a while when a caller falls.

**Record.** `game/packages/sim/src/challenges/rules-3.ts`, `wayIn` in `challenge.ts`, `callersSend` in `twists.ts`.
