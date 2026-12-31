---
status: accepted
date: 2026-12-31
topic: Enemies
fights: [archer]
fights-line: An archer with rock between you walks round it instead of shooting at the rock
---
# Archers walk round a rock instead of shooting at it

**Decision.** Where enemies hunt (the roads and the fights to rate), an archer doesn't draw while the land's own rock, a thorn hedge or a wall of water stands between it and you. It walks towards you, round the rock, until it has a shot. Then it keeps its distance as before, but it doesn't step back to where the rock would be between you again: it stands and shoots. A wall that a wizard raised it still shoots at, because that wears the wall down. A shot begun in the open is finished, so stepping behind a stone still saves you from it.

**Why.** The user, of six archers among stones (rating, 2026-12-31): the archers "don't consider line of sight, so they would just stand there and hurl arrows into the walls". In that fight 36 of 57 arrows left the bow with a stone in the way. They rated it 1 for fun, the lowest of the five, though it cost them the most health. The fight was meant to be about which stone to go to next, and one stone answered it for good.

**Costs.** Cover buys time, not safety, so fights with archers and rock get harder. Archers come nearer than they like while they walk round, which is also when you can get at them.

**Not changed.** The opening and Survive, which keep their old enemies. The drake-riders' and the great bows' shots, which have rules of their own. Bursts still reach whoever stands behind a rock outdoors ([why](2026-12-28-walls-stop-all-magic-indoors.md)).

**How it looks for rock.** Along the whole width of the arrow, or stones' corners catch it (a quarter of the arrows still hit stone when only the middle line counted). Without the standing still, archers at the edge of a rock trembled forth and back ten times a second.

**Record.** `rockBetween` in `game/packages/sim/src/enemies.ts`. Test: `challenge.test.ts`.
