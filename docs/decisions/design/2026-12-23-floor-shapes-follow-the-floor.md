---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# A shape you hold on the floor follows the floor

**Decision.** While you hold a cast whose shape is drawn on the ground, the aim is the ground under the cursor, whoever stands there: the burst (Shift+right click, its arc, its ring on yourself or Earth's line), a Shield wall, and a turret. From the press until it is cast. Everything else keeps [aiming at the body under the cursor](2026-12-22-aim-at-the-body-under-the-cursor.md): Strikes, Heavies, bolts, arrows, beams and sprays, and a Place pressed on somebody (a spring, a patch, a glyph) still starts at their feet.

**Except your own wizard:** a burst with the cursor on your own figure is [the ring on yourself](2026-12-24-on-yourself-is-your-whole-figure.md).

**Why.** The user, playing the infirmary: "arc aiming snaps weirdly when moving over objects. My expectation would be that it only cares about the floor" ([#708](https://github.com/magnevan/wizard-sim/issues/708)). The burst's reach and width come from how far off you aim, so jumping to somebody's feet both swung the arc and resized it. Drawn over the camp's six hurt, two pixels of mouse moved the aim by up to 2.5 u and swung the arc by 13 degrees; now it moves as the cursor does. "Arc" is read as the burst's, the cast the infirmary teaches; Claude gave the wall's quick arc and the turret's circle the same rule, because they are shown the same way; the user can veto that part.

**Trade-off.** With the cursor on somebody's chest the ground meant is about a unit behind them. A burst's arc is wide enough to catch them anyway; Earth's narrow line, aimed to the side, can pass behind them. The shape on the floor shows it before you let go.

**Rejected.** Easing the arc from one aim to the next: it would lag behind the cursor and still leave it. Dropping body aim altogether: Strikes and beams would miss whoever you point at again ([#538](https://github.com/magnevan/wizard-sim/issues/538)).

**How.** `game/packages/client/src/input.ts` (`aimPoint`). Only this screen's own input changes; gamepads aim by direction and are unchanged.
