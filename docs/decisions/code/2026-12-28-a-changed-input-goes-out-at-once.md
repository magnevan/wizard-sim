---
status: accepted
date: 2026-12-28
topic: Netcode
---
# A changed input goes out at once, and a slow line doesn't stop a friend's walk

**Context.** The scorer (`game/tools/net-score`) was given the true buttons, walk or aim of a friend, one at a time, to see what each is worth. With the true aim, over nine tenths of the hits a page showed and took back were gone. With the true walk, most of the visible corrections were. The buttons mattered little. But the recorded hand moves in jerks: neither its speed nor the enemies near the cursor foretell where it goes next, so what helps is to guess for less long.

**Decision.**
- **A page sends as soon as its input changed**, and otherwise every 33 ms as before (`news` in `packages/net/src/lockstep.ts`, `flush` in `netplay.ts`). In the claude.ai room it stays at 33 ms, as that allows about 40 messages a second.
- **The 0.25 s a silent friend walks on for count from when their last inputs came**, not from the tick those were for. Where inputs are always 0.25 s late, every friend used to stop and start. Inputs more than 0.75 s late don't move the friend on any further (`WALK_LATE` in `rollback.ts`): after a silence the line hands over old packets first, and they may have stopped long since.
- **An aim at a body's feet goes with that body.** The cursor on a body aims at its feet exactly (`client/src/input.ts` `aimPoint`), so the other pages can tell. A body that seems to have moved faster than 0.4 u a tick (`FLIT`) is another one born in the same slot, and is not followed.

**Measured** on 213 recorded stretches of one player's fights and walks, the three together (in brackets: between what bounds, 19 times out of 20):

| Pretend line | Friend's corrections, u | Everybody else's, u | Hits taken back | Ticks replayed |
|---|---|---|---|---|
| 100 ms | -13 % (-21 to -8) | -53 % (-73 to -32) | -24 % (-41 to -6) | -21 % (-23 to -19) |
| 200 ms | -9 % (-12 to -7) | -6 % (-14 to -3) | -9 % (-14 to -5) | 1 % (-1 to 3) |
| 120 ms, uneven, 5 % lost | -13 % (-17 to -10) | -37 % (-57 to -7) | -12 % (-20 to -3) | -8 % (-9 to -6) |
| 400 ms, uneven, 15 % lost | -19 % (-22 to -16) | -30 % (-44 to -14) | 0 % (-5 to 6) | 1 % (-1 to 2) |
| 100 ms, silent now and then | -6 % (-15 to 2) | -22 % (-35 to -3) | -22 % (-34 to -9) | -3 % (-9 to 2) |

On 128 stretches kept hidden from whoever tunes, the friend's corrections fell by 8, 7, 9, 19 and 6 % on the same lines, every bound below 0. Hits taken back fell by 8 to 18 %, but there are too few there to be sure. Replayed ticks went -13, **+11**, -1, **+7** and 0 %.

Sending changes at once gives most of it on the first three lines. On the worst line the walk rule does, with -14 of the -19 %. The aim at bodies changes nothing anyone sees; it takes 4 to 6 % off the replayed ticks, which pays for part of the extra packets' rewinds.

On a real WebRTC channel over a lossy relay (`scripts/net-loss.mjs --game`), 60 packets a second did better than 30 on every line that loses packets: with 200 ms and 20 % lost, 99 of 100 inputs were there within 0.22 s instead of 0.25 to 0.89 s. On a line that goes silent for 1 s in 8 the match stood still a little longer (3.4 against 2.8 % of the time).

**Rejected**, each tried on the fifth of the play with the most to correct:
- Letting a turning walk turn on: nearer the truth on average, but what a friend sees is every change of the guess, and there were more. 14 % more replayed, nothing gained.
- Letting a swinging aim swing on for 1 to 3 ticks: hits taken back changed by less than chance does, and 6 to 7 % more was replayed.
- Sending every frame: no better than sending changes, for nearly twice the data.
- Showing a friend's hits only when the guess is likely right: nothing known at that moment tells the wrong ones from the right. A hit shown while the friend's aim rested was taken back as often (12 % over 200 ms) as one shown while it swung (12 to 16 %).
- Letting small changes of the aim wait up to 4 ticks for the next rewind: 11 % fewer replayed ticks over 200 ms, but nothing seen gets better, and the friend's aim would follow later, which the scorer doesn't count.

**Consequences.** While somebody moves the cursor their page sends up to about 60 packets a second to each friend, twice as many as before. The inputs in them grow by only 6 to 10 %, but every packet has its own overhead on top, which the scorer doesn't count. While one friend is silent, the packets carry everything that friend hasn't confirmed, so the long ones go out up to twice as often too. The scorer's pretend lines don't slow down when more is sent; the relay test above does lose and delay packets but isn't a narrow line, and a real bad one hasn't been tried. When a line is backed up, packets are skipped as before ([full lines](2026-12-28-match-packets-skip-a-full-line.md)). The scorer's copy of the page's loop sends by the same rule.

All the recordings have one player each, so the friend only watches. What two people who fight side by side see of each other is not measured.
