---
status: accepted
date: 2026-12-26
topic: Sound
---
# Every element's rune key has its own small sound

**Decision.** Four of the older sounds are replaced, heard against today's on a film of the game; the user picked the new ones.

- **Rune keys.** Each of the nine elements has its own short touch, from a little gulp of water to a tap of stone, three takes of each, in place of one drop of water played at nine pitches. Steam and Ice, which no key makes, keep the drop.
- **A thrown rock landing,** and **Shield alone or Sigil alone on yourself,** each have a plain sound of their own, three takes of each. The Sigil's used to end a sucking sweep with a shrill ding.

**Why.** Astra listened to all 172 older sounds and scored them against the user's own words ("We need good normal sounds"; what is heard often mustn't tire). These were among the weakest, and the rune keys are the most heard sound in the game. They also never varied, which the user had just named as the problem (2026-12-26).

**Trade-off.** The nine notes made a queue a small tune, and that is gone: the keys tell elements apart by what they are, not by pitch.

**Not yet.** Astra also remade the Sigil's landing, the blows of Earth, Cold and Sigil on a body, and a wizard going down. The film didn't show those, so they wait until the user has heard them.

**How.** `composeQueue`, `composeMissileLand` and `ON_YOURSELF` in `game/packages/client/src/audio/recipes.ts`; takes and levels beside them and in `vary.ts`. Follows [no sound twice the same](2026-12-26-no-sound-twice-the-same.md).
