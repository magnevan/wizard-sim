---
status: accepted
date: 2026-12-25
topic: Sound
---
# The court's portals rip and snap, the ring lands harder, and the letter rustles

**Decision.** Four more moments at the opening's end are heard:

- **The wide portal** rips like heavy cloth for as long as it takes to haul it open.
- **A portal shutting on Arcane** snaps: dry, with breaking glass. The last one is the loudest.
- **The loose ring** has a new landing: one hard clunk into its track and a short ring. It replaces the first one, which the user called "fine for now, but feels a bit off".
- **Your letter** rustles as it lifts, then its seal cracks and the paper unfolds. A friend's is quieter, and one put away because its wizard walked off makes no sound.

**Why.** The user heard each over a film of the game: yes to the landing, the letter and the rip ("ripping is pretty good"), and "Maybe yes" to the snap ("I don't hear anything too offputting"). He heard the snap on the last portal only; the others use it at about half the level.

**Not in: goblin cries in the portal's sound.** The take had a band yelling as the portal opened. He would rather have "Enemies have charge sounds, and whatever enemies comes through the portal play their charge sounds", with a cooldown and some variation. That is a system of its own, still to be made and heard.

**Refused again, still silent.** The lamp's crystal going dark, cut dead as the light goes: "it sounds more like someone pressed mute rather than a sound finishing naturally". The ring struck by Earth: "hard to understand what this sound is supposed to portray physically".

**Trade-off.** The snap plays while Arcane's own hit sounds, in a loud fight, so nobody has judged it alone.

**How.** `SetPieces` in `game/packages/client/src/audio/set-pieces.ts`; the letter's times are in `letter-beats.ts`, shared with its picture. Follows [the first round](2026-12-24-sounds-of-the-second-half.md).
