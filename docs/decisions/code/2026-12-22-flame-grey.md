---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The grey flame room burns passive bodies that only Fire touches

**Context.** `#flame` is a throwaway test of one idea from the flow proposal (the flow after the yard, its ward line section, being proposed by the opening lead): guarding a fire, then guarding it from behind your own glass. The user has not picked that fight yet.

**Decision.** A heap is four passive bodies (archetype `heap`: rooted, clear of other bodies, `onlyFire`), so every spell that carries Fire lights or feeds it through the existing hit code and a blade does nothing. The closed glass is three barrier walls owned by the terrain. Goblins hold their spot on the heap through the mode's `holdAt`. Everything is in `sim/src/flame.ts` and `World.flame`; the map is a kit scene of its own, so nothing of the opening changes.

**Why.** Bodies are found by bolts, sprays, novas and burning floor alike. Taking the room out is deleting its file, scene and table rows.

**Numbers that differ from the brief**, after scripted play: pairs every 3 s (first after 0.5 s, from 9 u) because slower ones left a lone nova-caster untroubled; the brute leaves the fire only once it has lost a tenth of its health, since at a touch it stopped mattering; archers hit 1.5 times as hard.

**Rejected.** A heap as floor cells with fuel: a second fire system beside surfaces. A room derived from the practice ground: 54 u is too short for the line.
