---
status: accepted
date: 2027-01-01
topic: Tools, checks and tests
---
# The scripted wizard is fitted to some of the user's fights and judged on others

**Context.** The user asked whether the wizard that thinks ahead (`game/tools/wizard`) is worth making faster, or able to look further: "ultimately we just want the AI to be close to the behavior of players at a few different levels, so that it can reasonably accurately judge difficulty". Against all 32 of their rated fights, replayed exactly, it lost more than twice as much as they did in crowds, and next to nothing to archers, who were their hardest enemy.

**Decision.** Four changes to what it thinks, not how far:
- `worth()` counts each enemy within 7 u beyond the first (`mob`) and a ward that is up (`guard`).
- `ideas()` has more three-rune bursts, rings and placed spells.
- It no longer leans towards the spells the user casts (the count of them is gone): they don't want it to copy their spells, which a rebalance would undo and which hides other strong ones.
- `player` never notices nine in ten of the enemies' shots in the air (`overlook`).

The other levels are `player` with quicker or slower hands and eyes, no longer plans of their own.

`like.mjs` sets any run beside the user's own fights (`played.json`) and prints the fights it was fitted to apart from 13 that were kept aside.

**Why.** On the 15 fitted fights it is off by 0.42 health bars a fight instead of 0.86, and on the 13 others by 0.69 instead of 1.17. With the leaning towards the user's spells it was 0.48 and 0.75. Numbers and what is still wrong: [the exploration](../../explorations/2026-12-30-a-wizard-that-thinks-ahead.md#beside-all-rated-fights).

**Rejected.**
- Looking further: 5 s ahead instead of 3 is off by as much within luck and costs half as much time again. 2 s is clearly worse.
- Valuing each kill less the more enemies are left: it kited longer and lost no less.
- Letting a pilot that keeps further off play on in its thoughts: no difference.
- Miscasts at random: the replays don't show how often the user makes one.

**Consequences.** Win counts from before this can't be set beside those from after it. The kept fights are a check only as long as nothing is fitted to them; new rated fights are in neither list until somebody puts them in one (`FIT` and `KEPT` in `like.mjs`).
