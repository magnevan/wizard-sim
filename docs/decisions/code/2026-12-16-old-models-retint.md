---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Older made models in academy stone by rule; banner pole in iron with a gilt tip

**Context.** The user saw that some older models' textures "look a bit weird", naming the court's round banner column (sim (-96, 21)). An audit of every made model in the opening (`/mnt/project-files/old-models/audit.md` in the project files) found three that clash with the academy's stone: the round banner column (`setpiece.pier-round`, a grey-blue shaft), the square gate pier under the urn (`setpiece.gate-pier`, pink-brown) and the stand-in banner pole (a bare black stick).

**Decision.** `lab/kit-render.ts` keeps one list, `TRIM_STONE`, of the made models repainted in the walls' dressed stone by `inTrimStone` when they load. That covers every room, since all rooms load models through `loadKitArt`. The list was balustrade and pier; it now also has pier-round and gate-pier, and (2026-12-17) defence-tower, whose pink-and-brown checker pedestal stood out against the battery wall behind it. `inTrimStone` leaves gilt alone as before, and now also leaves strongly saturated painted colour alone (the column's blue enamel banner). Where it repaints stone, it also makes the stone matt in the model's metal/rough picture (metal 0, roughness about 0.85). The column's grey-blue was never in its colour picture: Meshy had marked its stone as metal, so it showed the sky whatever its colour, and a colour repaint alone changed nothing. Models with no metal/rough picture (balustrade, pier) are unchanged.

The banner's stand-in pole (used when no `banner-cloth` model exists, which is every banner today) is wrought iron (`IRON`, as the made lamps), with a short square base, a gilt ball finial and gilt knobs on an iron crossbar (`GILT`).

**Why.** One list in the loader is the rule, so a model added to it is fixed in every room and on every future map without touching a scene. Making the repainted stone matt follows from the same reading as the colour: the pixels are stone, so they shouldn't be metal.

**Rejected.**
- Setting `metalness` to 0 for the whole material. That also dulls the gilt, which the metal picture rightly marks as metal.
- Regenerating the models in Meshy. That costs credits, and the shapes are fine.

**Consequences.** No scene or compiled file changes. The repaint runs once per model at load (one canvas pass at 1024²). Stills: `/mnt/project-files/old-models/retint-*`.
