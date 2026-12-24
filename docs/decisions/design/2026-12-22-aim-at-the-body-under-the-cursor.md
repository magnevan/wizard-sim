---
status: proposed
date: 2026-12-22
topic: Spell grammar and elements
---
# Pointing at somebody aims at them

**Decision.** With the mouse on a body, spells and blades aim at that body, at its feet. Off it, the ground under the cursor counts again in the same frame. Built and in the game; the user can veto it.

- **Who counts:** whatever a spell or a blade can reach: foes, friends, the hurt, straw, vine knots, the drum. Never scenery, and yourself only for [a cast on yourself](2026-12-24-on-yourself-is-your-whole-figure.md).
- **What counts as on them:** the body as drawn, in its pose of that frame, so somebody lying down is picked along their whole length. Near misses count a little (0.2 u, 0.35 u for a small body). Squarely on one body beats near another; of two overlapping, the one in front.
- **Walking** still goes to the ground under the cursor.
- **A Place is settled where it is pressed.** On a body it starts at their feet; on the ground, it stays on the ground. From there it moves as the cursor does, so a wall drawn past somebody doesn't jump to them.
- **The ring stays yours.** With runes queued and the cursor at your own feet, a burst or a Place is the ring round you, whoever is drawn in front of them.

**Why.** The camera looks down at 46 degrees, so the ground under the cursor is behind whoever it is on: about a unit behind a goblin's chest, and close up that is 30 to 90 degrees off. In the [cold playtest of the opening](../../explorations/2026-12-22-cold-playtest-opening.md) both players swung again and again at straw with the cursor on it and missed ([#538](https://github.com/magnevan/wizard-sim/issues/538)).

**Trade-off.** In a crowd you can't aim at the ground just behind somebody by pointing through them; you point beside them. And a friend standing in front of a foe is who you point at.

**What it isn't.** No lock and no pull toward a target: a held beam follows the cursor, and leaves a body when the cursor does. Gamepads aim by direction and are unchanged.

**How.** `game/packages/client/src/view3d/body-pick.ts` names the body, `input.ts` (`aimPoint`) turns it into the aim that is sent. Only this screen's own input changes, so the sim, a partner's view and rollback don't know about it.

**Rejected.** Aiming at the plane of the wizard's chest instead of the ground: right for level ground and bodies of one height, wrong for somebody lying down, a brute, or a flight of steps. Only widening the blade's cone: hides the error for blades and leaves the beam wrong (blades got [their own forgiveness](2026-12-22-a-swing-hits-what-it-passes.md) as well).
