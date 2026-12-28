---
status: accepted
date: 2026-12-26
topic: Sound
---
# Sounds you hear often never play the same way twice

**Decision.** The user (2026-12-26): "I think one problem I'm feeling is that the sounds are quite repetitive. I heard that games sometimes use a few techniques to vary sounds to reduce this problem." Four of them are in, for every sound outside the menus:

- **A deck of takes.** Each sound's takes are dealt like cards: none comes back until the others have been heard, never one twice running.
- **Parts.** A sword's swing is a blade and a sleeve, a blow is a hit, the soft weight under it and, from a brute, some grit. Each part has its own deck, and some are left out now and then.
- **Small changes.** Each part moves by itself in pitch, level, brightness and when it comes in. All of them stay small: big pitch changes make a recording sound fake.
- **Backing off.** The more a sound has been heard in the last seconds, the quieter it gets, up to 6 dB (3 for your own). A warning meant for you never does.

Astra made 49 new takes: sword swings, sweeps and hits, goblin, brute, shield goblin and archer moves, and bursts of fire.

**Why.** Measured in a scripted minute of sword fighting, 670 sounds started. All 83 swings were one recording, most enemy moves had two or three takes, and one sound in five was the same take as the one before it. Now none is, and the 83 swings come in 32 combinations before pitch and level.

**Trade-off.** Two casts of one spell no longer sound identical, so a sound is recognised by its character and not by its exact recording. The menu's clicks stay the same on purpose.

The user picked it over today's on one fight played both ways (2026-12-26).

**More takes** (2026-12-28). Astra made more, so the blows of skeletons, cultists and dead knights, stones and fire landing, novas, Lightning's snaps, fists, struck shields and Blink have four to six each. Two old ones it heard as wrong are gone: a burst of fire close to thunder, and a struck shield that chirped like a menu. The user hasn't heard these yet.

**Not done.** Every weapon swings with the sword's takes, as they all shared its one recording before; a spear, maul or staff may want its own.

**How.** `game/packages/client/src/audio/vary.ts` has the numbers (`VARY`) and each take's level (`TAKES`).
