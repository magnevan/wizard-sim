---
status: accepted
date: 2026-12-31
topic: Menus, UI and onboarding
---
# The Tools panel has a ruler in u

**Decision.** A Ruler box in the Tools panel (or `?ruler=1`) draws distances over the fight, on your own screen only: rings round your wizard every 4 u, and a line to the cursor marked at every u with its length. Off by default.

**Why.** Magne, judging what 12 u is for Blink's price: "is there a good way to visualize 12u?", then "Can we make some sort of ruler tool in the game, to help visualize u?" (project chat, 2026-12-31).

**Rejected.**
- A key of its own (F6, the first build): Magne, "Ruler could just be in the tools menu right?" (the thread, 2026-12-31).
- Measuring between any two points by clicking: a click casts, and the distances the rules use start at your wizard.

**Record.** `game/packages/client/src/ruler.ts`; the project thread "Add a ruler for distances".
