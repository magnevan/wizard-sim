---
status: accepted
date: 2026-12-23
topic: Audio
---
# In a crowd, danger to you is heard first

**Decision.** Every sound has one of three tiers (`game/packages/client/src/audio/mix.ts`): yours (attacks aimed at you or starting within reach, what you do, what happens to you), the fight round you, and the background (footsteps, a friend's blows, attacks at others). Yours has its own limits and is never turned down for the crowd. The others get quieter as the last half second fills up, dip briefly under a warning at you, and lose their voices first. Distance is measured from the wizard or the camera, whichever is nearer.

**Why.** In a simulated fight with 40 enemies, 20 of the 42 attack warnings aimed at the listener never played: all enemies' warnings and swings shared one limit of five. Magne asked for "whatever is best practice for games"; what others do, and the measurements, are in the [exploration](../../explorations/2026-12-23-sound-in-a-crowd.md).

**Trade-off.** A friend's fight sounds further away than it looks. The dip works on a bus, so it also catches sounds already playing, held ones included; the crowd's part is set as each sound starts and doesn't change after.

**Rejected.** Making your aura yours too: it can sit on you for a long time, and nothing needs you to hear it. More tiers, or a score per sound: FMOD's manual warns that many priority levels make loud sounds more likely to be cut. More voices at once: nothing was being lost for want of them.
