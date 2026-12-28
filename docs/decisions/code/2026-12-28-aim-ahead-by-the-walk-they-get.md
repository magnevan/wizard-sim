---
status: accepted
date: 2026-12-28
topic: Sim and determinism
---
# Enemies aim ahead by the walk a wizard gets, not by the speed they push with

**Decision.** Whoever aims ahead of a walking wizard (archers, priests, shamans, grabbers, charges, fire pots, the ballista) asks `walkOf` (`sim/src/walls.ts`) where that walk ends: rock and barriers stop it, and it slides along a wall that runs up or across. Along other walls it ends where it meets them.

**Why.** Somebody who walks against a wall keeps their full speed in `vx` and `vy`, because the wall only puts the body back. Aiming by that speed, an archer shot up to 5 u past them, into the rock. The user saw it on the [fight storyboards](https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE): "It feels like enemies are not fighting back". In that fight 14 of 20 arrows ended in or right beside the rock and 3 hit.

**What it changes.** Fights beside walls get harder, and open ground stays as it was. The same scripted wizard loses 232 health in that fight instead of 71. In a corridor 6 u wide with archers at both ends the bench's wizard loses 3.0 health bars instead of 0.9 ([where they stand](../../explorations/2026-12-28-where-they-stand.md)). Only where enemies hunt (`mode.hunts`: the roads and the foes room) do archers, grabbers and charges aim ahead; fire pots and the ballista do everywhere.

**Rejected.** Taking the speed into the wall away when a body is pushed out of it: that changes how every wizard and every knocked-back body moves and slides, for the sake of an aim. Archers checking for a clear line before they shoot: they already had one, to where the wizard stood.

**Not covered.** A wizard who pushes against an enemy's body gets nowhere either, and is still led as if they did.
