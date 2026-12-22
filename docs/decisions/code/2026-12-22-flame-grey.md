---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The grey flame room burns passive bodies that only Fire touches

**Since then:** the room plays the whole shield fight, with one heap (a log cart) and no brute ([its volleys](2026-12-22-flame-volleys.md)). What is below on bodies, glass and stampers still holds; the numbers for two heaps and the brute don't.

**Context.** `#flame` is a throwaway test of one idea from the flow proposal (the flow after the yard, its ward line section, being proposed by the opening lead): guarding a fire, then guarding it from behind your own glass. The user has not picked that fight yet.

**Decision.** A heap is four passive bodies (archetype `heap`: rooted, clear of other bodies, `onlyFire`), so every spell that carries Fire lights or feeds it through the existing hit code and a blade does nothing. The closed glass is three barrier walls owned by the terrain. Goblins hold their spot on the heap through the mode's `holdAt`. Everything is in `sim/src/flame.ts` and `World.flame`; the map is a kit scene of its own, so nothing of the opening changes.

**Why.** Bodies are found by bolts, sprays, novas and burning floor alike. Taking the room out is deleting its file, scene and table rows.

**Numbers that differ from the brief**, after scripted play: pairs every 3 s (first after 0.5 s, from 9 u) because slower ones left a lone nova-caster untroubled; the brute leaves the fire only once it has lost a tenth of its health, since at a touch it stopped mattering; the second heap takes 14 s of burning.

**Making the glass matter.** At the second heap every stamper comes from the north, so a pane beyond the heap stands in their way. A barrier has no hit points of its own, so the room counts blows on it: ten from goblins or three from the brute break the whole pane, and the field's cracks show it. A goblin that was hit goes back to the fire after 2 s. Scripted, alone and with two, the second heap goes out 0 to 1 times with a pane and 3 to 4 times without, and takes about 18 to 20 s to burn against 24 to 27. The aim was twice as long without; the opening lead chose to ship it as it is, for a person to judge. A second try (pairs every 2 s, the brute at 65% burned) narrowed the gap, to about 24 to 28 s with a pane against 27 to 29 without: the extra goblins wear the pane down.

**Rejected.** A heap as floor cells with fuel: a second fire system beside surfaces. A room derived from the practice ground: 54 u is too short for the line.
