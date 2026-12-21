---
status: accepted
date: 2026-12-21
topic: The opening and the battery
---
# Prompts sit just over the rune panel, and the battery's camera looks a little north

**Decision.** A lesson's prompt (the battery's, the yard's, the infirmary's) shows at the bottom of the view, just over the rune panel or the turret's bar, in one row: its few words, then the keys. The top of the view stays clear. Round the battery's lotus turrets the camera aims a little north of your wizard, so you see more of the ground the enemies cross; it eases in as you walk up and out as you leave. The distance is `LEAD` in `game/packages/client/src/view3d/battery-lead.ts`.

**Why.** Magne, pin p16 at the turrets, 2026-12-20: "Tooltip shouldn't be up top where enemies are. Camera should be centered a little more north".

- One row, because two rows over the rune panel hid the ground at the turret's foot.
- The lead stops where it does so that your wizard's feet stay clear of the prompt. A couch party spread north to south gets less of it, so nobody ends up under the panel.
- The one-time tip about rearranging runes uses the same spot, so it waits until no prompt is showing.

**Rejected.** A lead of 4 to 5 u, as first suggested: the prompt would cover your wizard's feet. Only moving the battery's prompt: one place for prompts is easier to learn, and the yard's sat over the ground you fight on too.

**Record.** [Issue #414](https://github.com/magnevan/wizard-sim/issues/414). Prompts are still [keys as pictures](2026-11-12-key-prompts-as-pictures.md).
