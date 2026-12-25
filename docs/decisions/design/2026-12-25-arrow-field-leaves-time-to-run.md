---
status: proposed
date: 2026-12-25
topic: The opening and the battery
---
# The arrow field leaves real time to run between volleys

**Decision.** At the shield fight's arrow field the ground is clear for at least 2.5 s after each volley lands, so about half the field is crossed per go. The words say run only while at least 1.5 s are left. An arrow hurts less: a plain walk costs about half your health and no longer puts you down. Numbers: `FLAME` in `game/packages/sim/src/flame.ts`.

**Why.** Cold players were told to run when no run could be made (issue 852). In scripted runs a careless walker used to fall every time.

**Rejected.** Keeping the damage with longer gaps: a walker still loses 80 of 100.

**Record.** Issue 852, the opening lead's brief.
