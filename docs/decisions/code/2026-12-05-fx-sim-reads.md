---
status: accepted
date: 2026-12-05
topic: 3D view
---
# The effects' questions about the sim live in one module

**Context.** The spell effects (`game/packages/client/src/view3d/fx/`) decide what to draw by asking the sim: is this cast a Water nova, is this rock carrying Steam, does this Self cast draw Burn? Those questions (`isWaterNova`, `carriedOf`, `selfDraws` and about forty more) were spread over `self-mix.ts`, `missile-look.ts`, `geyser.ts`, `zone-sigil.ts` and `standins.ts`. The stand-ins must answer the same questions as the real effects, or a family drawn as a stand-in shows twice or not at all (#79).

**Decision.**
- `fx/from-sim.ts` holds every classifier the effects and the stand-ins share: the burst, nova, patch and imbue tests per element, the carried-rock and geyser extras (`carriedOf`, `geyserExtra`, `GEYSER_STEAM`, `ROCK_STEAM`), `selfDraws`, and `isArcaneBlast` (a static method of `ZoneSigils` before).
- `self-mix.ts` is gone. Its `selfDraws` moved too.
- `from-sim.ts` imports only the sim, `decal.ts` (a type) and `spray-drop.ts`, so any effect can import it without an import cycle.
- Two placeholder ids got names saying what they are: `geyser.ts`'s `STEAM` became `GEYSER_STEAM`, and `missile-look.ts`'s `STEAM` (100) became `ROCK_STEAM`.

**Why.** One home per question makes the stand-in and the real effect agree by construction. The moves were done with `scripts/move-decls.mjs`, so the code moved unchanged and only imports changed.

**Rejected.**
- Moving the direct reads of `w.missiles`, `w.zones` and `w.bodies` out of the effects as well. Each effect walks those arrays its own way, so a shared reader would only rename them (#84).
- Moving `GeyserWatch` (geyser.ts) and `caltrops-extra.ts` into it as well. They keep state between steps, and a classifier module should hold none.

**Record.** Issue #79.
