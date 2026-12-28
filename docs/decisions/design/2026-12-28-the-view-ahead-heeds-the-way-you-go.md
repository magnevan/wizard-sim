---
status: proposed
date: 2026-12-28
topic: Menus, UI and onboarding
supersedes: [design/2026-12-27-the-view-slides-ahead-walking-down]
---
# The view slides ahead when you really walk down, or when an enemy comes from under the panel

**Decision.** The camera slides up to 6 u ahead of you as you walk down the screen, so the rune panel doesn't cover the way. Two things call for it:

- **You walk down.** It goes by your last few steps (about 3 u), not by the moment. Less than about 40 degrees below sideways it stays where it is; from 60 degrees it slides all the way. It goes back once you clearly walk up (more than 30 degrees).
- **An enemy the red arrows point to is where the panel lies**, and isn't after somebody else. One who only waits or works gets no arrow, so the camera doesn't give them away either. This also works while you stand, but not while you back off up the screen, short stops included (about a second if you go straight up, less on a slant). Once they are in sight, or gone, the view stays where it got to.

It never slides while you cast or place something, so the ground under your aim stays put. The panels are unchanged, and it stays out of the way where a place already leads the view (the battery's turrets, the last fight's portals, a camp's fire).

**Why.** The user, after playing with the first version: "it's a little too sensitive if I'm only walking a little bit down, but mostly sideways", and on ambushes from below: "It's not fun to be jumped from behind the UI" (thread, 2026-12-28). The first version ([record](2026-12-27-the-view-slides-ahead-walking-down.md)) slid from 24 degrees below sideways, by the last fifth of a second. It also fed itself: with the mouse held still, the slide moves the ground under the cursor, which bends the walk further down, so a walk 30 degrees below sideways ended at 50.

Measured on four recorded matches of the user's own (43 minutes, of which about 27 played): the view moves about 40% less, and nearly 60% less while walking mostly sideways. Enemies coming at them are behind the panel for 40 s of play instead of 56, and reach them with under a second in sight at 5 moments instead of 9.

**Trade-off.** A slide for an enemy moves the ground under your cursor while you stand, until you press to cast. Walking down, the slide starts about a second later. With the view ahead you see about 14 u up the screen instead of 20, so whoever chases you from above comes into view later. If you walk slanting down with the mouse held still, your path still bends a little further down as the view slides. With several wizards on one screen the lead is shorter, so nobody ends up at the top edge.

**Rejected.**
- Only a calmer rule, without the enemies: slightly more of them came as a surprise than with the first version.
- Going back to the middle when you walk sideways: more swaying, and the enemies below are covered again.
- Places of interest calling for it too: somebody would have to mark them in every room.
- From the first round: fading the panels (runes hard to read just as a fight begins), always aiming below the wizard (takes the same ground from the way up), going back as you stop (sways at every stop).

**Record.** `game/packages/client/src/view3d/walk-look.ts`; Tune › URL options › View ahead, walking down (`?downlead=`, 0 turns it off).
