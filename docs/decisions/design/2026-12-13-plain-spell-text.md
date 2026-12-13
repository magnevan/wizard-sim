---
status: proposed
date: 2026-12-13
topic: Menus, UI and onboarding
---
# Spell text is written plainly, effect first, for the player

**Decision.** Every spell, weapon and guard description says what happens first, in short sentences joined with words rather than colons, in the player's verbs, and leaves out how the rules work inside. The rules are in [Writing game text](../../presentation/game-text.md). The 2026-12-13 pass rewrote the descriptions in `rules-c.js` (and the 40 identical lines in `rules-d.js`) and the hands' moves in `help-model.ts` to match. Names and meanings didn't change.

**Why.** The user asked for the spell descriptions to sound less like an LLM wrote them. The text had the usual tells: a colon joining every clause, "not X but Y" setups ("Unlike the arc, it all lands up front: no channel"), closing taglines ("The quick wall.", "Defence is Shield's job."), stock phrases ("an escape or a gap-closer", "fire and forget, for a scattered team"), and design history inside player text ("Life keeps the one-shot volley that the Shard stream replaced", "as in Magicka"). The help panel shows only a description's first sentence or two, so a first sentence that sets up instead of saying what the spell does costs the most there.

The pass also fixed what it found:
- Rain lasted about 7 s, not the 5 s the text said, and channels are free for 2.5 s, not 5 s (`config.ts`).
- The Mending bulldoze showed a raw `{w}` to players; glyphs said "a arcane blast".
- Several lines read wrong when cast on an ally ("the ally take more damage", "if the ally were already wet").
- The help panel's Ice bow still described the old fan of three icicles; the bow draws a single lance.

**Rejected.**
- Rewriting `rules-d.js` in full: it is the next rule set, and most of its text has changed since C. It gets the same pass when [the D thread](../../threads/spell-rules-d.md) builds it into the game.
- Adding flavour text: no one asked for it, and the panel has no room.

**Record.** [Writing game text](../../presentation/game-text.md); the help panel's port is [its own record](2026-12-13-help-panel-3d.md).
