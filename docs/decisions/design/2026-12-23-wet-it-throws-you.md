---
status: accepted
date: 2026-12-23
topic: The opening and the battery
---
# Wet, the lighthouse's lightning throws you; dry, it only stings

**Context.** The lighthouse's well runs wild and throws lightning. The user's direction (2026-12-23): the shocks could knock you back "so that it's not really feasible to just brute force yourself there", a water ward might stop you getting wet, and you might wet the core to overload it and then fix it. They agreed to the pictures ("Yes, build toward these"). The lesson has to be read off what happens, so nothing explains it in words and nothing is blocked. The numbers and the smaller choices below are the builder's; the user can turn any of them round after playing.

**Decision.**
- **Waves soak whoever stands on the low rock or the quay's outer edge**, once a wave, as one Water rune. Any ward takes most of it, and glass or a wall stops it. On the rock the water runs over the old road and leaves only the south rim dry.
- **A bolt falls on the wettest wizard on the dark rock** every 2.4 s, sooner with friends on it (1.3 s with four, each still struck no more often than every 1.5 s). Sparks run to their feet 0.4 s before. Wet, they are thrown about 5.5 u, never into the sea. Dry or warded, it is 5 damage and a flinch. The same wizard is spared for 1.5 s after a hit, and lightning never puts anybody down, and it leaves the frozen alone. With nobody there it falls in the sea and on the bare rock.
- **The first wave comes as the first wizard steps ashore and the first bolt a second after it**, so that everybody's first bolt finds them wet. The exception is somebody who crosses while friends still fight the goblins in the water: the sea is calm then so that the goblins can be seen, so no wave comes and the bolts only sting.
- **Water on the crystal sets everything off at once**, eleven bolts all round, and it goes dark. Fire makes it flare. Working it by hand (X) while it is wild throws you off it.
- **Water counts anywhere in the arch's opening** (since 2026-12-24): sprayed, in a beam, placed, as a ring or a burst, from a blade, or as a glyph laid there, which the wild crystal sets off itself. A fresh player had sprayed the crystal and nothing happened, because the game counted it 2.2 u to the right of where it is drawn, against the stone. X reaches it from anywhere in front of the arch, too. The numbers are `gem` and `reach` in `LAMP` (`game/packages/sim/src/lighthouse.ts`).
- **X on the dark crystal mends it.** Lightning comes to everybody, the downed get up, no more bolts fall, and over 6 s the sea eases to about three quarters, so that waves still run in a little at the quay for the fight to come.
- **If nobody thinks of Water:** after 20 s by the wild crystal, whatever they have tried, and every 12 s after that, a wave's spray reaches it and for a moment it falters. That shows the answer without a word.
- **No bolt ever falls on the pale rise**, the great flash included, so that pale means safe.

**Measured** with test wizards, seconds from stepping ashore to the lighthouse, for one, two and four of them from five start times each:

| On the way up | Seconds | Throws | Lowest health |
|---|---|---|---|
| No care taken | 7.4 to 10.8 | 1 to 4 | 72 |
| Shield | 5.9 | 0 | 98 |
| Water ward | 6.1 | 0 | 94 |
| Fire on yourself after each wave | 6.1 to 8.4 | 0 to 2 | 77 |
| Along the south rim | 8.7 to 13.8 | 2 to 5 | 53 |

Nobody fell in. The throws are the party's together. Four wizards who freeze the gap by placing Cold now take about 25 s until the last is ashore, up from 17, because the first ones over are already being struck; with the ring or the spray it hardly matters.

**Rejected.** A bolt every 1.6 s: wet wizards were thrown up to 16 times, close to locked in place. Waves that only wet the rock's north side: whoever walked straight up the road stayed dry and never met the rule.

**Trade-offs.** A plain Shield does as well as a Water ward, so the Water ward is an answer and not the answer. Brute force does work, at a cost of a few seconds and some health: it is a lesson, not a gate. Teleporting past the dark rock skips it.

**Still open.** Whether a new player finds Water without the falter, and whether 20 s is too long to wait for it. Sounds: a wave breaking and running over the rock, the crackle before a bolt, the strike and its thunder, the crystal's flare, the falter's spray, the great flash, going dark, and the hum once it is mended. None goes in before the user has heard it.
