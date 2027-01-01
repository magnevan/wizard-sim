---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Small ones who get round a runner, as a trial

**Decision.** For the user to try, off in the normal game: two more trial rules in the fights room.

- **Small ones get round you** (`hunt.flank` at 0.5). While you walk, half of the goblins, skeletons, cultists, shades and wolves who come after you run to places all round where you will be in 1.5 s (`hunt.before`), 6 u out (`hunt.wide`). From 5 u on their way bends towards you, and within 3 u they go straight in. The other half chase you or cut you off as today, and for a wizard who stands nothing changes.
- **Everyone gets round you**: that, and [archers who surround you](2027-01-01-threats-from-more-than-one-side.md).

**Why.** The user (chat, 2026-12-31): "if you are able to just put the enemies in a ball, or line so all threats come from one direction it seems you're already half way to winning." ... "Other enemies are a little less clear, since flanking takes time. But standing in a ball is definitely a bad tactic". Today these enemies [spread round you](2026-12-23-goblins-fan-out.md) only from 14 u on, so they end up behind somebody who runs.

**Running without a spell** (`game/tools/wizard/circle.mjs`, six tries, at the distance that costs least). Health bars lost in 10 s, and the share of the time when all enemies were on one side:

| | Today | Small ones get round you |
|---|---|---|
| The goblin crowd at step 3 | 0.33, 63 % | 1.01, 6 % |
| crowd-open | 0.54, 62 % | 0.68, 11 % |
| gang-open | 0.31, 97 % | 0.35, 30 % |
| Bones all round | 1.54, 70 % | 1.79, 0 % |
| Two knights and their bows | 0.87, 83 % | 0.73, 45 % |
| The waves at step 3 | 0.78, 65 % | 0.87, 15 % |

So the ball goes. In the big goblin crowd running circles costs three times as much; in the other five about the same as today.

**What it can't tell.** The scripted wizard at the user's level won 73 of 96 tries at these six fights with the rule and 82 without, and 79 with everyone getting round it: a little harder at most. Whether it feels like being hunted or only like a mess is for a person to say.

**Rejected.** All of them going round (`flank` at 1): nobody presses you then, and circling the goblin crowd cost as little as today (three tries, an earlier version). Going in already from 6 u: where you circle close to them the ball stays (gang-open 84 %). Going straight in once at their place: some then turned back and forth between it and you twice a second.

**Record.** `flankSpot` in `game/packages/sim/src/hunt.ts`; `small-round` and `all-round` in `game/packages/client/src/trial-rules.ts`.
