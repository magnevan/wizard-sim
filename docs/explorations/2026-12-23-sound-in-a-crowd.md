# Sound in a crowd

Issue #716. What the player hears when a lot happens at once, and what changed. Built on 2026-12-23 ([record](../decisions/code/2026-12-23-danger-heard-first.md)), after the user asked for "whatever is best practice for games".

## Before

- **How many:** at most 28 sounds at once, the quietest cut first. Each kind of sound has its own limit, and gets quieter as it repeats.
- **How far:** full volume within 11 units of the middle of the screen, then falling to a bit under half at 20. Walls halve a sound and dull it.
- **What matters:** nothing knows whether a sound is about you. An imp winding up at a friend across the field counts the same as a brute winding up at you.

## What a big fight does

Measured on one simulated fight: 20 seconds, four wizards casting by script and not dodging, 40 mixed enemies, heard from the first wizard. One seed, so read the sizes as rough.

| | Before | Built |
|---|---|---|
| Attack warnings aimed at you that play | 22 of 42 | 31 of 42 |
| How loud those are against everything else (median) | 9 dB under | 2 dB under |
| Buried 10 dB or more under the rest | 45% | 13% |
| Overall level | -16.7 dB | -18.0 dB |

The number of sounds isn't the problem: nothing was cut for want of room. Warnings are lost because every enemy's warnings and swings share one limit of five, and the ones that do play sit under other people's hits. An imp's or a brute's windup is the moment to move, so a missed one costs health.

The 11 that still don't play in the built version each start together with another warning close to you, so no moment of danger is silent.

## Other games

From search summaries and talk descriptions, not read in full.

- Diablo IV limits how many copies of each sound play at once ([quarterly update, October 2021](https://news.blizzard.com/en-gb/article/23731236/diablo-iv-quarterly-updateoctober-2021)), and has a talk on voice limits, importance and ducking ([GDC](https://gdcvault.com/play/1034343/-Diablo-IV-Audio-Systems)).
- Overwatch scores each enemy by whether it looks at you, shoots at you and how near it is, then lifts the greatest threats and dims the rest ([PC Gamer](https://pcgamer.com/how-overwatch-uses-sound-to-pinpoint-threats-you-cant-see)). A far enemy aiming at you counts for more than a near one that isn't ([PCGamesN](https://www.pcgamesn.com/overwatch/overwatch-devs-on-creating-a-game-you-can-play-by-sound-and-announcing-dolby-atmos-support)).
- NieR: Automata measures distance from near the player, not the camera, so the mix holds when the view moves ([PlatinumGames](https://www.platinumgames.com/official-blog/article/10027)).
- FMOD's manual warns against many priority levels ([FMOD](https://fmod.com/docs/2.03/api/managing-resources-in-the-core-api.html)).
- Wwise's HDR lets loud, important sounds push quiet ones down ([Audiokinetic](https://audiokinetic.com/en/blog/wwise-hdr-overview-and-best-practices-for-game-mixing)).

## What was built

1. **Danger to you comes first.** An attack aimed at you, or starting close enough to catch you, your own casts and hits on you have their own room and are never turned down for the crowd. The trade-off: a friend's fight sounds further away than it looks.
2. **The crowd makes room.** The busier the last half second, the quieter the rest: up to 4.5 dB for the fight round you, up to 9 for footsteps, a friend's blows and attacks at others. All of it dips for under half a second beneath a warning at you.
3. **Out of room, the least important goes**, and only then the quietest.
4. **Distance is measured from you**, not only from the middle of the screen. A wall fades a held sound instead of switching it, and the opening no longer has a stone hall's echo.

No new sounds. The numbers are in `MIX` (`game/packages/client/src/audio/mix.ts`).

## Open

- Should an attack on a friend who is nearly down count as danger to you as well?
- Nobody has judged it by ear in play yet.
