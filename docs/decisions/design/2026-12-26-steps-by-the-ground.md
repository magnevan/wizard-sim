---
status: accepted
date: 2026-12-26
topic: Sound
---
# A wizard's steps sound like the ground they walk on

**Decision.** Every step used to be a boot on stone, also across a meadow. Now there are steps for grass, packed earth, the forest floor, snow and shallow water, 38 takes made by Astra, beside the five on stone. A path worn through a meadow sounds of earth, a meadow under trees of the fallen leaves that are drawn there, and a puddle you made yourself splashes. Steam lost its static too: a flame put to steam, a puddle boiling off and the hanging cloud have recordings where two of the three were made in code.

**Why.** The generated roads are nearly all grass and earth, and the user finds the game repetitive: his own feet are what he hears most. Part of the round he lets in before hearing it ([record](2026-12-26-the-road-has-sounds.md)).

**Trade-off.** The new steps are a touch quieter than those on stone, so crossing onto grass gets softer. Timber still sounds of stone, and so do the feet of brutes and knights on any ground: they have steps of their own.

**How.** The view knows what is drawn under a point (`underfootAt` in `world/kit-ground.ts`, from the ground map's cells: worn, floor, and the leaves under crowns; `snowLies` in `world/snow.ts`) and hands that to the director, which asks the sim about water first. The sim isn't involved, so nothing about it can differ between players.
