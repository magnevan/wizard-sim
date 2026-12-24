---
status: accepted
date: 2026-12-24
topic: Client and UI
---
# A left press held on the HUD becomes a walk

**Context.** A player held left click to walk south-west, the hold started on a ward's chip, the wizard stood still and lost the ward (#777). The same chip lay across the middle of the prompt line.

**Decision.** A left press the HUD takes (`client/src/input.ts`) is a click only for 300 ms. Held longer, it is given up and walks, and the ward stays. The chips sit over the health panel's top edge, under the line a prompt ends on (`painted-hud.ts`, `WARDS`); with a guard in hand its bar moves beside them.

**Why.** Ending a ward costs Concentration and time to raise again, so it takes a deliberate click. A walk that starts on a chip still has to walk.

**Rejected.** Moving the chips only: wherever they sit, somebody's walk can start on them.

**Consequences.** Anything else added to the HUD's own presses gets the same click limit.
