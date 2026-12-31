---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# Two trials with less mobility: short escapes, and slower for everyone

**Trials, off by default.** Two more entries in the switch of [the Blink trials](2026-12-31-a-blink-priced-by-distance.md), in the fights to rate (`#challenge`). The normal game doesn't change, and the user decides whether either stays.

- **Short escapes.** A Blink costs steeply more past 6 u, so it reaches 12 u from a full bar and less from a lower one. Haste is 1.4x instead of 2x. Concentration comes back fast only once you and the enemies haven't hit each other for 10 s, instead of 5. Enemies are as they are. You still get out of a ring, but not out of the fight.
- **Slower for everyone.** The same, and you walk 4.2 u/s instead of 5.5, enemies run at about three quarters of their pace, and skeletons don't leap. Shades, bees and wolves, who walk about as fast as you or faster, also walk a quarter slower. Everybody else's walking pace, their other charges and their shots stay.

**Why.** The user (chat, 2026-12-31): "Right now the character feels hyper mobile (unless we run out of concentration, and even then we have haste). And in some ways, we've also balanced enemies against this, because they are very fast, leap etc." and "it feels like a lot of my fights are about blinking for distance, waiting for runes to regen and then unleashing some burst".

A long Blink pays for itself. Measured with eight goblins at arm's length on open turf, the wizard moved away and nobody casting (8 directions, median):

| Moved | Stands still, first hit after | Walks on, first hit after |
|---|---|---|
| 8 u | 2.0 s | 5.5 s |
| 20 u | 4.2 s | 11 s (up to 20 s where the ground is clear) |

The 40 Concentration is back in about 6 s if you break off (5 a second for the first 5 s, then 15), and in 8 s if you keep hitting them from afar.

**The scripted wizard** at the user's level, which Blinks about as far as the user does, 8 fights with 6 tries each. Health bars lost, and tries lost, of 48 (of 12 for the two fights in waves):

| | Today | Short escapes | Slower for everyone |
|---|---|---|---|
| All eight | 0.45 ± 0.07, 1 lost | 0.63 ± 0.08, 6 lost | 0.70 ± 0.09, 5 lost |
| The two in waves (`gang-more`, `crowd-more`) | 0.82, 1 lost | 1.22, 6 lost | 1.42, 4 lost |

Under the trials it was told to Blink 10 u instead of 18, since it doesn't learn a new reach by itself. So both are harder, mostly where more enemies come before you have your runes back. The slower walk of shades, bees and wolves was added after these runs, which have none of them. It says nothing about how they feel, and a player would find other answers than a script does.

**Costs.**
- With less distance, walls may become the answer to everything; they were cut back on [2026-12-28](2026-12-28-walls-spread-thin.md) for being too strong.
- Grabbers, which the user already finds frustrating, get worse when you can't get far away.
- A slower walk makes the long roads longer. Only fights are tried here.
- `runes.fightFor` also lengthens how long queued runes come back after a hit, which helps the wizard a little.

**Rejected.**
- Only a slower wizard: with today's enemies it loses more and falls far more often than with slower ones (it fell in 6 of 48 tries against 3, before the script Blinked like the user), without anything new to do about it.
- Regen that slows while you are chased. The user, 2026-12-26: "That feels weird".

**Record.** `SHORT` and `SLOWER` in `game/packages/client/src/trial-rules.ts`.
