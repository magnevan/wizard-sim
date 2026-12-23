---
status: accepted
date: 2026-12-23
topic: Client and UI
---
# The waves' panels are page elements, the edge marks are drawn

**Decision.** The wave banner, the power-up lists and the run's last card are DOM in the painted HUD's dress (`wave-panel.ts`), like the painted HUD itself. What the banner says is worked out apart from how it looks (`wave-text.ts`). The marks at the screen's edge are drawn on a canvas of their own at the screen's full resolution, on the page only while there are any (`edge-marks-core.ts`): the HUD's canvas is scaled up in hard pixels, which made them jagged on a dense screen.

**Why.** The panels are text that changes a few times a wave, which the page lays out and sharpens for free; the marks move every frame, which a canvas does cheaper.

**What follows.** The canvases lie under the panels, so a mark would hide behind the banner: the panels report where they lie (`covers()`, measured only after a change, as measuring lays the page out) and a mark stands just past one that lies on its spot. Foes chase a friend off screen, so their marks would share a spot: marks are placed one at a time, wizards first, each at the free spot nearest its own along the edge.

**Rejected.** Painted pictures of their own for "Deep fire" and the like: a ring round the element's picture tells it from the power-up that uses the same one.
