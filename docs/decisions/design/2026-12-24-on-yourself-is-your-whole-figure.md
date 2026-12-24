---
status: accepted
date: 2026-12-24
topic: Spell grammar and elements
---
# Anywhere on your own wizard is on yourself

**Decision.** With runes queued, the cursor on any part of your wizard as drawn (hat, robe, boots), or within 1 u of the feet as before, casts on yourself. The shape on the floor shows the ring before you let go.

- **The burst** (Shift+right click) is the ring there, whoever else is under the cursor. It lets go of you 0.15 u past your outline, so the shape changes once, cleanly, and doesn't flicker at the edge.
- **A Place** (a spring, a patch, a glyph) and **a Self cast** land at your own feet there. If somebody stands in front of you under the cursor, it is still them.
- **What you were on when you pressed counts.** While you hold the cursor still, a burst or Place on yourself stays there, and an arc stays an arc, though the view or your own arm moves under it.
- **A Place pressed on yourself** stays at your feet while the cursor is anywhere on you, and goes on from where it leaves you. One pressed elsewhere and drawn past you doesn't jump to you; it is on yourself only at your feet.
- **Unchanged:** a sword's swing, a bolt, a beam and a spray go where they did, to an enemy behind you too. A Shield wall and a turret still go by the floor alone, with their ring within 1 u of the feet. Dismissing your own ward with a double-tapped Shield also still needs the cursor at your feet.

**Why.** Four of the six players in the [cold playtest of the whole opening](../../explorations/2026-12-24-cold-playtest-whole-opening.md) had trouble with it; one pointed at their hat, chest and robe in turn with three patients waiting, got the palm each time and wrote "I feel silly" ([#820](https://github.com/magnevan/wizard-sim/issues/820)). The camera looks down at 46 degrees, so a cursor on your chest means the ground 1.8 u behind your feet, and on your hat 2.4 u. In the practice yard's crowd of 12 goblins, 37 % of the pixels showing your wizard gave the ring before, and all of them do now.

**How this fits [a shape on the floor follows the floor](2026-12-23-floor-shapes-follow-the-floor.md).** That record answers "arc aiming snaps weirdly when moving over objects. My expectation would be that it only cares about the floor" ([#708](https://github.com/magnevan/wizard-sim/issues/708)). It stands for everybody else: the arc passes over goblins, friends and the hurt without noticing them. Your own figure is the one exception, and the arc doesn't jump to it: it becomes another shape, the ring, at one edge you can see.

**The price.** A burst aimed at the floor just behind you, up the screen, is harder: that floor is under your own hat, so you aim a little to the side or further on. In the same crowd 24 % of the pixels showing a goblin gave the ring instead of the arc (11 % before). None of those goblins was more than 3 u away and the ring reaches 4.2 u, so it still hit each of them.

**Rejected.** An enemy under the cursor winning over your own hat for the burst too: the burst never aims at bodies (#708), and in a crowd the shape would flicker between ring and arc. A wider circle at the feet: to cover the hat it would take in the floor on every side. Sending the figure to the sim: it is a matter of this screen's picture, so only the aim changes.

**How.** `game/packages/client/src/input.ts` (`aimPoint`), `view3d/body-pick.ts` (`offLimbs`, with 0.2 u for the cloth that hangs outside the skeleton). The sim, a partner's view and rollback don't know about it. Gamepads are unchanged.
