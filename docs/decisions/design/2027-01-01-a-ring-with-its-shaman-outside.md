---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [sung-from-outside]
fights-line: New fight, a closing ring whose shaman sings from outside it
---
# A ring that closes, with its shaman outside

**Decision.** In Sung from outside the thorns close in as in The closing hedge, but the shaman stands 20 u up the screen, outside the ring and off the screen, with five times a shaman's health, two shieldbearers and a brute. They keep their places until a wizard is within 9 u or hurts one. Goblins and skeletons crawl out of the thorns across from you for a minute and a half, or until he falls. So there are three ways:
- **For good, and dear:** burn a way out (Blink stops at thorns) with goblins at your back, and beat him behind his guards. Nobody more comes, and the thorns wither.
- **For a while, and cheap:** burn a piece. It grows shut after 14 s.
- **Leave it:** fight every group in less and less room, 12.5 u down to 4.5 in the first 35 s. With the last of them beaten the thorns wither too, and he is left.

**Why.** The user on Empty hands in the ring (2027-01-01): "I liked the idea of something closing me in that I could either deal with permanently in a more difficult/costly way or deal with more temporarily in a cheaper way, or just kind of ignore." ... "In practice, the shaman just died right away, so it didn't really work out."

**What was measured.** Scripted wizards never set out for him, so the second column puts them outside the ring at the start: it shows what being out is worth, not what it costs to get there.

| Level | Begins inside, won | Begins outside, won | Health bars lost, inside and outside |
| --- | --- | --- | --- |
| Player | 1 of 16 | 5 of 8 | 1.6 and 0.8 |
| Expert | 16 of 16 | 8 of 8 | 1.5 and 0.4 |

(At the player's level one try inside and three outside hadn't ended after 180 s and count as not won. None of those outside was lost.)

**Rejected.**
- Runes dropped on the ground beside it, as in Empty hands in the ring: "very annoying more than fun".
- Brutes in two of the later groups: in so small a ring they did most of the harm, and a script at the player's level won 1 of 8, the expert 5 of 8.

**Open.** Whether getting out is so good that the other two are no choice.

**Record.** `game/packages/sim/src/challenges/rules-3.ts`, `postOutside`, `tickOutside` and `outOfThorns` in `game/packages/sim/src/twists.ts`.
