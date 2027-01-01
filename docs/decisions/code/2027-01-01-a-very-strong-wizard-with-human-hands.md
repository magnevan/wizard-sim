---
status: accepted
date: 2027-01-01
topic: Tools, checks and tests
---
# The very strong scripted wizard has human hands and no list of spells

**Context.** The user wants a wizard strong enough to find strong ways to play and to tell whether a fight can be won at all, but without cheating, such as a cursor or keys that are instant. `best` has no hands at all, and both choose among attacks somebody wrote down.

**Decision.** A level `master`: quick human hands and eyes, no misjudging, and attacks with any mix of the six runes that hurt (`MIXES`). Ways of playing are written after the level (`master+front`), as what it may cast and how near it stays (`STYLES`). `--combat` plays by the New combat set, `--secs` says when a fight is given up.

**Why.** It won 37 of 40 tries at the ten hardest fights it wasn't tuned on, so a fight it loses is worth a look. [What it found](../../explorations/2027-01-01-a-very-strong-wizard.md).

**Rejected.**
- Looking 5 s ahead instead of 3: loses no less, for half as much work again.
- Casting as fast as its hands allow, or as slowly as the user: it wins as often and loses about as much, so it keeps a pace between the two.
- Mixes built by hand without the rules' cancels: a third of them lost runes as they were pressed. They now go through `addElement`.
- Saving runes by valuing them more (`thrift`): no better.

**Consequences.** It knows the rules exactly, so a win shows that hands can do it, not that a person would. It can't judge co-op.
