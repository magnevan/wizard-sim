---
date: 2026-12-22
status: accepted
topic: Sound
---
# Life mixes three of its versions, and Arcane sounds like plasma

**Decision.** The healing spells take the parts the user liked best from four versions compared in the Sound Lab:

| Spell | Part | Version |
|---|---|---|
| Beam | Contact | Grace (bowed strings) |
| Beam | Stream | Canopy (unfurling leaves) |
| Spring | Placing it | Grace |
| Spring | While it lasts | Current (soft air) |
| Spring | Each heal | Grace |
| Ring | The ring | Pulse (a double heartbeat) |

The Arcane beam, blast and nova take the new plasma sounds, which the user marked Right.

**Why.** The user, on the beam: "I didn't like canopy at first because it sounded a bit aggressive, but its grown on me. The sounds from grace are also ok, but only in moderation. Maybe just from the contact." On the spring: "Canopy is definitely too aggressive for this type of passive effect. [...] Grace, current, grace seems to be the best combo out of these."

**Rejected.** Pulse for the beam: "the choppyness doesn't fit a beam". Canopy for the spring, as above.

**Still open.** The beam's two parts and the spring's heal are marked Close, not Right.

**How.** `LIFE_KIT` and `ARCANE_KIT` in `game/packages/client/src/audio/kits.ts`; the versions are in `life-studies.ts`, in the Lab only.
