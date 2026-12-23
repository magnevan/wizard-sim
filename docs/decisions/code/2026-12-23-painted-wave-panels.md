---
status: accepted
date: 2026-12-23
topic: Client and UI
---
# The waves' panels are page elements, the edge marks are drawn

**Decision.** The wave banner, the power-up lists and the run's last card are DOM in the painted HUD's dress (`wave-panel.ts`), like the painted HUD itself. What the banner says is worked out apart from how it looks (`wave-text.ts`). The marks at the screen's edge stay on the HUD's canvas, now drawn smooth at screen size instead of in HUD pixels (`edge-marks-core.ts`).

**Why.** The panels are text that changes a few times a wave, which the page lays out and sharpens for free; the marks move every frame, which a canvas does cheaper.

**What follows.** The canvas lies under the panels, so a mark would hide behind the banner: the panels report where they lie (`covers()`, measured only after a change, as measuring lays the page out) and the marks drop below them. Foes chase a friend off screen, so their marks would share a spot: a wizard's keeps its place and the others step along the edge.

**Rejected.** Painted pictures of their own for "Deep fire" and the like: a ring round the element's picture tells it from the power-up that uses the same one.
