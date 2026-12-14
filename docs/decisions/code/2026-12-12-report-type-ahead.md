---
status: accepted
date: 2026-12-12
topic: Client and UI
---
# The report box's stand-in keeps what is typed while the box loads

**Context.** Issue #122: the F8 report box loads on first use ([lazy dev panels](2026-12-10-lazy-dev-panels.md)), and while its chunk was on its way `ReportSlot` swallowed every key with no field to take them, so a player who pressed F8 and started typing lost the first words.

**Decision.** While the box loads, `ReportSlot` in `game/packages/client/src/lazy-panels.ts` turns each key into text with `typeAhead()` (characters, AltGr's included; Backspace; Shift+Enter for a new line) and stops it reaching the game; the box then opens holding that text, caret at the end (`ReportBox.show(text)`). A plain Enter in that window is swallowed rather than kept for later, so nothing is filed from a box the player hasn't seen. Once loaded, `ReportBox.key()` puts the focus back on the field before the press's default action, so a key pressed while the field had lost the focus (a click on the game) goes into it too.

**Why.** It keeps the box's whole module out of the entry chunk, at the cost of a small key-to-text function that covers what a player types in the first fraction of a second.

**Rejected.**
- A plain textarea made at boot by the stand-in and handed to the box: the field would type exactly like the real one, but the stand-in would own the box's DOM, and the box's look and layout would sit in two files.
- Replaying the swallowed key events into the box once it loads: synthetic key events don't insert text in a browser.

**Consequences.** Keys beyond those (arrows, Delete, paste with Ctrl+V) do nothing until the box appears. `npm run check:report` holds the box's chunk back while it types, so first-open typing stays tested.

**Record.** [Issue #122](https://github.com/magnevan/wizard-sim/issues/122).
