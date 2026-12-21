# Spell Atlas

Spell Atlas: the whole spell tree as a form x cast grid, with the rule sets.

## Feedback (artifact db)

the Spell Atlas, the whole tree under proposal C as one form × cast grid, plus a Structures section. `depth-c.js` counts what each rune-pool depth can reach. `rules-d.js` holds the rules the game runs (runs in node too; the element identities and the casting styles, built under `docs/threads/spell-rules-d.md`). `rules-c.js` is the previous set, kept as a record. `audit-c.js` counts element additions that change nothing (`node audit-c.js rules-d.js` audits D; `depth-c.js` takes the same argument); run it after any rule change, and keep inert additions at 0. `audit-a1.js` audits the old proposal A. Its db holds `answers` (questions) and `cells` (per-cell ratings).
