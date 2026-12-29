---
status: accepted
date: 2026-12-21
topic: The opening and the battery
---
# Prompts sit over the health panel, and the battery's camera looks a little north

*Since 2026-12-29 there is no health panel; the prompt stands left of the rune keys: [the screen round your wizard](2026-12-29-the-screen-round-your-wizard.md).*

**Decision.** A lesson's prompt (the battery's, the yard's, the infirmary's) shows at the lower left of the view, over the health panel, and stays there while you drive a turret. The top of the view stays clear, and so does the ground at your wizard's feet. Round the battery's lotus turrets the camera aims a little north of your wizard, so you see more of the ground the enemies cross; it eases in as you walk up and out as you leave. The distance is `LEAD` in `game/packages/client/src/view3d/battery-lead.ts`.

**Why.** Magne, pin p16 at the turrets, 2026-12-20: "Tooltip shouldn't be up top where enemies are. Camera should be centered a little more north".

- A couch party spread north to south gets less of the lead, so nobody ends up under the rune panel.
- The cost: a partner, or the next turret's circle, to the lower left of you can be behind the prompt. Your own turret and circle stay clear.

**Rejected.** In the middle, just over the rune panel, as the issue suggested: tried in one row and in two, it hid the possession circle it asks you to step into and the goblins at the turret's foot. At the right: the F1 help panel opens there. Only moving the battery's prompt: one place for prompts is easier to learn, and the yard's sat over the ground you fight on too.

**Record.** [Issue #414](https://github.com/magnevan/wizard-sim/issues/414). Prompts are still [keys as pictures](2026-11-12-key-prompts-as-pictures.md).
