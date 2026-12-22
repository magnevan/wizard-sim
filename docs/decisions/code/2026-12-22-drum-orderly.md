---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The drum room's orderly is no body, and the Sweep's slack is a mode hook

**Context.** The first play of the drum room asked for someone who brings you back, since the drum hurts; found taking a pair with one Sweep hard on a touchpad; and didn't understand "get in under the arms".

**Decision.**
- **The orderly** (`sim/src/orderly.ts`) is a spot on the floor and two timers per seat in `w.drum`, not a body. The view poses the infirmary's nurse there. While the drum is calm she heals anyone within `ORDERLY.reach`. While it is loose her lamp is dim and heals about a third as fast, and once the drum has stopped it is spent. A wizard who faints lies with 1 hp for `DRUM.faint` s and gets up with `ORDERLY.raise` of their health. How fallen wizards get up is a placeholder here, as in the battery.
- **The Sweep** reaches `DRUM.sweepSlack` further against straw, through a new `Mode.slack` that `weaponBlow` adds to a blow's reach, and the pairs hang a little closer (`DRUM.pairHalf` 1.5 to 1.35).
- **The safe floor** is drawn from `safeRadius()`, which comes from where the straw hangs and the two bodies' radii; the danger band is drawn from the same number.

**Why.** With no body, nothing can hurt, push, aim at or count her without a rule each. The plain Sweep already takes every bearing, so aim never mattered: only where you stand did. Slack on the straw alone widens that without changing the blade in any other room.

**Measured** (calm, real inputs): standing places beyond the ring from which one Sweep folds an arm, 2.3 u² before and 5.0 after; across at r 7, 1.5 u before and 2.7 after. A Strike folds from none, before and after. Wild, from r 7.2, the timing window went from 6 to 16 ticks a passing arm.

**Rejected.**
- Her light going out as the drum breaks loose: that is when the straw starts to hurt.
- Getting up whole: falling over would heal faster than she does.
- A body with an "untouchable" flag: every blow, spell, shove and target pick would have to ask.
- A longer Sweep for the blade: every room would change.
- Hanging the pairs much closer: a Strike would start to take both.
- Healing paused in a hop: no other heal pauses for one.

**Consequences.** She stands south-west, far enough in that her circle is clear of the practice ground's bench. Wizards walk through her. The straw falls up to about 0.4 u past the drawn blade. A wizard struck while in her light starts healing on the same tick. A fainted wizard's hp is 1 and not full while they lie, only in this room.

**Record.** [Drum state](2026-12-21-drum-state.md), [the bout](2026-12-22-sergeant-bout.md), [the first stage](../../explorations/2026-12-21-first-stage.md).
