# Writing game text

How spell, weapon and guard descriptions are written: the text the Spell Atlas and the in-game help panel (F1) show. They are two texts for two readers. The Atlas's lives in `tools/spell-atlas/rules-d.js` (synced into the game by `npm run sync-rules`, for the names and the costs) and may run ahead of the game. The panel's lives in `game/packages/client/src/help-text.ts`, with the hands' moves in `help-model.ts`, and says only what the game does today. A change to a spell usually needs both.

## Who reads it

A player with runes queued, reading in a lull, often with a partner waiting. The panel shows one sentence for each way to cast, whole and never cut, and the rest under the chosen one: what else to know about this spell and a line for each added element. The Atlas shows the whole text.

## The rules

- **Say what happens first.** "A cone of water that soaks and pushes." The effect comes before any condition, cost or tip.
- **One idea per sentence, joined with words.** Use a full stop or "and", "but", "so" rather than a colon or semicolon. One colon in a description is fine; a chain of them reads like notes.
- **Use the player's verbs.** Hold, let go, drag, aim at yourself, cast. "Release" is the Sigil action, so a mouse button is "let go".
- **Talk to the player.** "You", "your team", "enemies". Leave out how the rules work inside ("Earth is the material, so..."), what the spell replaced, and comparisons with Magicka. Those go in the Atlas's design notes or a decision record.
- **No setups or verdicts.** No "not X but Y" or "unlike the arc" contrasts, no closing tagline ("The quick wall.", "Defence is Shield's job."), and no stock phrases ("an escape or a gap-closer", "fire and forget").
- **Concrete over clever.** Name the thing: "a rock stops at the first body it hits", not "no rock pierces".
- **Numbers only from config.** Durations and reaches in the text ("about 7 seconds") must match `game/packages/sim/src/config.ts`; check them when you touch a line.
- **Say only what is particular to this spell.** What is true of a whole kind isn't repeated on each one: what a Binding is, how to block or charge, what being wet does, that friends can be hit. The row names the cost in one word. (The user, 2026-12-24: "That's context that would have to repeat too much".)
- **Metres.** 1 u is written 1 m.
- **Say the surprising harm.** What hurts the caster, what also heals enemies, what stops your own team.
- **Templates must read for an ally too.** Many lines are filled in for "you" and for "the ally". Write them so the verb doesn't depend on the subject ("every hit on {w} lands harder", not "{w} take more damage").

## Checking a change

The panel: `help-model.test.ts` reads every one and two rune queue for leftovers and length, and `help-numbers.test.ts` casts the spells and compares the panel's numbers. `?help=1&helpq=shield,fire&helprow=3&helpstats=1` shows a row in the game.

The Atlas: dump every text the rules can produce, then read it for leftovers (a stray `{w}`, "a arcane", a colon chain):

```
node -e "const R=require('./tools/spell-atlas/rules-d.js');for(const q of [['fire'],['shield','earth'],['sigil','life']])for(const c of ['force','area','place','self','conjure'])console.log(R.resolve(q,c).title+': '+R.resolve(q,c).text)"
```

Then run the Atlas audits (`node tools/spell-atlas/audit-c.js`) and `npm run sync-rules` from `game/`.

## Context

The rules come from the 2026-12-13 text pass ([decision](../decisions/design/2026-12-13-plain-spell-text.md)). They draw on Wikipedia's *Signs of AI writing*, by way of the [humanizer](https://github.com/blader/humanizer) checklist, and on tooltip advice to lead with the effect and keep it short.
