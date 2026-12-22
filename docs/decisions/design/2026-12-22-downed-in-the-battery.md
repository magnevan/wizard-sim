---
status: superseded
date: 2026-12-22
topic: The opening and the battery
superseded-by: [design/2026-12-22-healed-back-from-below-zero]
---
# Placeholder: downed in the battery's fight, you can get up again

**Decision.** This is a placeholder so nobody gets stuck, not how reviving should work in the game; that design is [#440](https://github.com/magnevan/wizard-sim/issues/440). For now, on foot in the battery's fight, a wizard out of health lies where they fell.

- A friend standing by them gets them up: Survive's Rally, with the same range, time and health.
- Winning the step gets everyone still down up at half health, as clearing a Survive wave does.
- After 20 s down you get up by yourself, at Rally's health. A friend who left the game still stands in it, so without this you could wait for ever.
- With everyone down, a moment later the party gets up where it fell, with full health and runes. The attackers are gone and the step starts over: on foot after the well runs dry, from its first group; at the turrets, that group comes again once someone takes one.
- Once the fight is won, nobody stays down, until [the glass comes back](2026-12-22-glass-runs-west.md). From then on the rules above hold again, anywhere on the map.

**Why.** You never got up, so a player alone was stuck ([#433](https://github.com/magnevan/wizard-sim/issues/433)). Reusing Rally means co-op players learn one rule for both places, and falling gives a friend something to do. The step, not the whole fight, starts over because it is a lesson: nobody should replay the turrets because they lost on foot.

- The cost: with no penalty but the step, falling alone is cheap.
- The well keeps failing through a restart, so the story moves on.

**Rejected.** Getting straight back up, as outside a fight: falling would mean nothing. Back to the battery's gate: a walk back that teaches nothing. Full Rally health on a won step: Survive gives half.

**Record.** Magne, 2026-12-21, in the thread "Fix getting stuck when downed": "Uh, I mean that's definitely not how revive should be in the game. But we could leave it as a placeholder." The yard and the infirmary keep their rule: nobody stays down there. Numbers: `PERKS.rally*` in `game/packages/sim/src/config.ts`, `BWAVES` in `game/packages/sim/src/battery-waves.ts`. Code: [Rally is one module with two homes for its state](../code/2026-12-22-rally-shared.md).
