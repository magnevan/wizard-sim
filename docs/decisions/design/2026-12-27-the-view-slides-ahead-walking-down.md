---
status: proposed
date: 2026-12-27
topic: Menus, UI and onboarding
---
# The view slides ahead when you walk down the screen

**Decision.** When you walk down the screen, the camera slides up to 6 u ahead of you, so you see about as much ground before the rune panel as there is above you. It stays there when you stop or go sideways, and goes back as you walk up. It holds still while you cast, so your aim stays where it was. The panels themselves are unchanged. It works in every room, and stays out of the way where a place already leads the view (the battery's turrets, the last fight's portals, a camp's fire).

**Why.** The user, from inside the game (report R-tqojlv-2j7d, 2026-12-27): "when we're walking downwards, it would be good if we did something to not have the UI obscure so much of the visual". With your wizard in the middle of the screen, about 20 u of ground show up the screen and 7 before the rune panel on the way down. In that match the goblins of a barricade stood under the panel until he was nearly on them; with the lead all but the hindmost are in the open at the same moment.

**Trade-off.** Walking down, and standing after it, you see about 14 u up the screen instead of 20. Whoever chases you from above comes into view later. With several wizards on one screen the lead is shorter, so nobody ends up at the top edge.

**Rejected.**
- Fading the panels while you walk: what is under them stays hard to read, and the runes are hardest to see just as a fight begins.
- Always aiming below the wizard: it takes the same ground from the way up, where nothing covers the view.
- Going back to the middle as you stop: the picture would sway at every stop, with the cursor's aim under it.

**Record.** `game/packages/client/src/view3d/walk-look.ts`; Tune › URL options › View ahead, walking down (`?downlead=`, 0 turns it off).
