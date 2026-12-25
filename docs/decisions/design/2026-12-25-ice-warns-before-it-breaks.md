---
status: accepted
date: 2026-12-25
topic: Spell grammar and elements
---
# Ice cracks and shakes for a second before it breaks

**Decision.** In the last second of a freeze the ice on a body cracks, lets the body's own colours back through piece by piece, and shakes three times, each harder than the last. Most of the ice stays on until the body is free, so a body that still stands frozen, and that Earth would still shatter, never looks free already. No text, no bar, nothing on the ground.

**Why.** Enemies stay frozen for 6 to 10 s since [2026-12-24](2026-12-24-a-one-rune-freeze-pays-off.md), long enough to walk up to a brute, and the ice was there in full and then gone ([#832](https://github.com/magnevan/wizard-sim/issues/832)). A second is enough to step away or land the breaking blow.

**Not Earth's shatter.** Shattering throws chunks, chips and a cold puff away from the blow. Here nothing leaves the body: no chunks, no burst, no light.

**A short freeze** (a wizard's under an enemy's cold, a tired body's) spends at most its last 40 % on the warning, so it looks frozen first. Friends and wizards warn the same way.

**The limit.** The harbor's cold store and the quarry's hammer hold their frozen at 1 s left for as long as they need them, so the warning can't be longer than 1 s without that ice looking cracked all the time (`THAW_WARN`).

**How strong.** The user turned down a first version with dark, thick cracks, half the ice gone and a bigger shake ("Make it subtler"), and picked the stronger of two softer ones: thin blue cracks, a few bare patches, a smaller shake.

**Rejected.** The softest version, with almost no bare patches: hard to notice on the harbor's snow. Chips falling off the ice: the nearest thing to a shatter. A ring or a timer over the head: another marker to read, and the body can say it.

**Record.** `game/packages/client/src/art/thaw.ts` (the timing), `litLook` in `art/model-pose.ts` (the cracks); tests in `game/packages/client/test/thaw.test.ts`. To see it: the effects lab, `cast3d.html?spell=life/self&scene=ice&frozen=1`.
