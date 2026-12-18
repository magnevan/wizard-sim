---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Warm stone keeps a warm-neutral shade under the golden light

**Context.** After golden + grade 3 became the opening's default (code/2026-12-17-golden-grade), the route's re-film (`walk-2026-12-18/gaps.md` #1) found the shade on paving and sandstone reading lavender and grey on every paved stop, where the Astra repaints keep it warm-neutral with gold sun. Three things pushed it violet: the golden mood's sky fill (0x9a9cf2) and ground bounce (0x4c4a6a), the blue fill that shaded dark setts take (kit-ground.ts cloudify, `clFill`), and grade 3's cool split and violet lift.

**Decision.** The golden sky fill is a mauve grey (0xb8aec8) and its ground bounce a warm stone (0x6a5848); the dark-setts shade fill is near neutral (0.92, 0.92, 1.0) instead of blue. Grade 3 and 4 have a stone pair (`gStoneCool`, `gStoneLift` in view3d/fx/stage.ts): pixels of warm hue (red to yellow, a little colour) take a warm-neutral shade multiplier and lift instead of the violet ones. Everything else (lawns, roofs, robes, the sky) keeps the violet split.

**Why.** One fix by hue in the grade reaches every stone surface on the map at once, and spells stay exact (the grade still fades out under the effects' mask). The sky change alone left the grade re-violeting the stone; the grade change alone left deep shade, which is mostly sky, blue.

**Rejected.** Neutral cool and lift for everything: the lawn's blue-green shade and the violet accents Magne picked with golden (design/2026-12-17-golden-light) would go too.

**Reach.** The dark-setts fill, the finer dapple, the courts' drift share (`PAVE_DRIFT`) and the brighter sunlit lawn live in the shared cloudify code. They act only in moods with leaf shade or a shade fill (golden and morning), so day, dusk and night are unchanged and morning takes them too. The `sandsetts` palette is shared, so the district room's battery setts turn mauve-tan as well, which is the same stone family.
