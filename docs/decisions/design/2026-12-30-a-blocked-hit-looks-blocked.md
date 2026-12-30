---
status: accepted
date: 2026-12-30
topic: Enemies
---
# A blocked hit looks and sounds blocked

**Decision.** What a goblin's shield, a wheel or rock stops no longer looks like a hit that landed:

- A shield goblin holds his shield up square before him for just as long as it stops anything, and lets it sink when it doesn't (stunned, frozen, knocked down).
- The spell glances off to both sides in its own colour, with splinters of the shield or wheel. He neither flashes white nor flinches, and is only rocked back a little.
- The more his shield has stopped, the more splinters fly, the further he is rocked, and past half of what it holds the knock on wood has a split in it. As it gives way it bursts, with a crack, and he goes down. It is gone while he lies there, and he brings out another as he gets up.
- A shot that breaks on rock (a cliff, a raised wall; not ice or a hedge) throws the same streaks with stone chips and a little dust, and a short knock on stone.

**Why.** The user (chat, 2026-12-30): "I don't fully understand how the shield guys work", and "We could try out some visual and audio cues to better indicate something was blocked." The game contradicted itself: he blocked everything from the front with his shield hanging at his side, and the quarter that gets through ([shields give way](2026-12-26-shields-give-way.md)) made him flash and flinch as if the whole hit had landed. Nothing showed that the shield was wearing out.

**Rejected.** Three versions stood side by side in playable recordings with sound, beside the old look; the user picked "B: glances off and wears out" on a card. Not picked: the same without any sign of wear, and one with a glint and the ring of the shield's iron.

**What it costs.** More flies about in a crowded fight. The number over him still shows the quarter that got through.

**Record.** `game/packages/client/src/view3d/fx/blocked.ts` (what flies), `src/guard-hits.ts`, `raiseShield` in `art/model-pose.ts`, sounds in `audio/recipes.ts` (`composeShieldKnock`, `composeShieldBreaks`, `composeRockStops`). The sim only tells: `EV.blocked`, `blunted` on the hit that got through, `EV.guardGone`, `EV.shotStopped`. Try it at `?room=foes&at=line`.
