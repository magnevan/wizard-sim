---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# A defence's bar is drawn like the rest of the HUD

**Context.** While you drive a [fire lotus](2026-12-19-lotus.md) the rune keyboard makes way for the defence's own bar. That bar was the last piece of the bottom of the screen in the old pixel style, beside a painted keyboard and, since [the prompts were painted](2026-12-24-a-power-is-named-at-once.md), painted hints. The opening's lead asked for it; the user can turn it round.

**Decision.** The bar has the painted frame, lettering and key caps, and says what it said before: the name, "X, Step away", one cap for each rune the lotus holds, filling from the bottom until it lights, and under them the bar that shows how fast the crystal refills it. While a long flame drains it the bar goes from gold to a dull ember orange, and shrinks from the right as the runes run out (not to red: that is the health bar's). As the crystal fails, its right end goes dark red.

**Dropped.** The little bright dot that ran along the refill bar and the flicker of a filling rune: the caps rising already show both.

**State.** `client/src/device-panel.ts` draws it, `hud-core.ts` (`device`) reads the world for it. The pixel canvas under the HUD is gone, so `hud-core.ts` draws nothing any more.

**Record.** [The opening thread](../../threads/opening.md).
