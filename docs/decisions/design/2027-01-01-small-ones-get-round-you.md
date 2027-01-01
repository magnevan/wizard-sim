---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Small ones who get round a runner, as a trial

**Decision.** For the user to try, off in the normal game: two more trial rules in the fights room.

- **Small ones get round you** (`hunt.flank` at 0.5). While you walk, half of the goblins, skeletons, cultists, shades and wolves who come after you run to places all round where you will be in 1.5 s (`hunt.before`), 6 u out (`hunt.wide`). Within 6 u of you they go straight in. The other half chase you or cut you off as today, and for a wizard who stands nothing changes.
- **Everyone gets round you**: that, and [archers who surround you](2027-01-01-threats-from-more-than-one-side.md).

**Why.** The user (chat, 2026-12-31): "if you are able to just put the enemies in a ball, or line so all threats come from one direction it seems you're already half way to winning." ... "Other enemies are a little less clear, since flanking takes time. But standing in a ball is definitely a bad tactic". Today these enemies [spread round you](2026-12-23-goblins-fan-out.md) only from 14 u on, so they end up behind somebody who runs.

**Running without a spell** (`game/tools/wizard/circle.mjs`, six tries, at the distance that costs least). Health bars lost in 10 s, and the share of the time when all enemies were on one side:

| | Today | Small ones get round you |
|---|---|---|
| The goblin crowd at step 3 | 0.33, 63 % | 0.86, 6 % |
| crowd-open | 0.54, 62 % | 0.55, 31 % |
| gang-open | 0.31, 97 % | 0.42, 84 % |
| Bones all round | 1.54, 70 % | 2.15, 50 % |
| Two knights and their bows | 0.87, 83 % | 1.09, 45 % |
| The waves at step 3 | 0.78, 65 % | 0.94, 29 % |

So the ball goes, and circling costs more, most of all in the big goblin crowd. It stays cheap in the smaller groups.

**What it can't tell.** The scripted wizard at the user's level won 49 of 72 tries at these six fights with the rule and 51 without, but not in the same fights: the goblin crowd went from 8 to 2 of 12, Bones all round from 2 to 7. Twelve tries are few, but the rule may well make some fights easier, since who runs to a side isn't striking meanwhile. With everyone getting round it, it won 43. Whether it feels like being hunted or only like a mess is for a person to say.

**Rejected.** All of them going round (`flank` at 1): nobody presses you then, and circling the goblin crowd cost as little as today (three tries, going in within 3 u). Going in only once within 3 u: fewer stay on one side, but the skeletons, who kept running to their places beside you instead of striking, cost less than today.

**Record.** `flankSpot` in `game/packages/sim/src/hunt.ts`; `small-round` and `all-round` in `game/packages/client/src/trial-rules.ts`.
