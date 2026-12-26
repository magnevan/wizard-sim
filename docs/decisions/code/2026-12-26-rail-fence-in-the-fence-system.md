---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# The village's rail fence is a style of the fence system, not a model

**Context.** The rail fence and the goblins' leaning stakes in the paintings were first made as loose Meshy pieces (`dress.rail-fence`, `dress.leaning-stakes`). The user: "Ideally the railings and stakes will also work with the fence system we have built into the game".

**Decision.** A new style, `rail` (`fences.py` `STYLES`, `railSpan` and `railPost` in `kit-fence.ts`): two whole logs let through thick round posts, their cut ends poking out. It bends, racks on a slope, steps at a terrace, stops at houses and takes a farm gate, like every style. `stakes` moves toward its painting: longer pale points on darker bark. The loose pieces stay for a broken or fallen bit beside a run.

A log's wood grain now runs along the log (`Mesher.tri`'s `grain`). The fences' wood picture ran up every face, which drew bands across anything that lay flat, such as the poles of a stockade.

**Why.** A run fits any generated road without a gap or an overlap, and draws in one mesh with the other timber.

**Rejected.** Tiling the Meshy piece along a run: it can't bend, follow a slope or end at a gate, and the same knots come back every 3 u.
