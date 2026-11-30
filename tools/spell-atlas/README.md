# Spell Atlas

Spell Atlas: the whole spell tree as a form x cast grid, with the rule sets.

## Feedback (artifact db)

the Spell Atlas, the whole tree under proposal C as one form × cast grid, plus a Structures section. `depth-c.js` counts what each rune-pool depth can reach. `rules-c.js` holds the rules the game runs (runs in node too). `rules-d.js` is the agreed next rule set (the element identities and the casting styles, 2026-11-28), not in the game until `docs/threads/spell-rules-d.md` swaps it in. `audit-c.js` counts element additions that change nothing (`node audit-c.js rules-d.js` audits D; `depth-c.js` takes the same argument); run it after any rule change, and keep inert additions at 0. `audit-a1.js` audits the old proposal A. Its db holds `answers` (questions) and `cells` (per-cell ratings).
