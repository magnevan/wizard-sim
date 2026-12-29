---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# What an allied fighter wears is kept in one of seven places after the seats'

**Context.** Wards, auras and a Life ward's health were kept per seat, `i + p * MAX_SEATS`. [Soldiers can wear them now](../design/2026-12-29-ward-the-soldiers-beside-you.md), and there are 96 bodies with up to eight wards and more auras each: arrays for all of them would make every snapshot larger for the few who wear anything.

**Decision.** `Seats.wearer` holds the bodies of up to `ALLY_WEARERS` (7) allied fighters who wear something. Their wards and auras lie after all the seats' in the same arrays, so a seat's index is what it was. `wearPlace`, `wornAt` and `wearerAt` (world.ts) go between a body, its place and an index; `wearers` lists who may wear something, and whoever draws or sounds it asks `wearersAbout`. A place is taken by the cast and given back when the soldier dies or wears nothing. With all seven taken, a ward aimed at another soldier lands on yourself, and the mark says so beforehand.

**Why seven.** A click on a ward's chip travels in the four bits of an input's `press1`. 1 to 8 are the wizards' wards; 9 to 15 are the seven places (`allyClick`).

**Consequences.** The recorded hashes changed because the arrays are longer, not because anything plays otherwise: with only the old lengths hashed, the old recordings passed.
