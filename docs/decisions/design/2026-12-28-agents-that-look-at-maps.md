---
status: accepted
date: 2026-12-28
topic: Process and repo
---
# Agents that know nothing look at generated lands, and flaws are fixed in the generator

**Decision.** Generated lands are judged by agents that see only pictures of them. Each flaw is led back to the rule that made it, the rule is fixed, and fresh lands are looked at again. The user's own complaints aren't told to the critics: they are the test of whether the critics see what the user sees. Scripts and rules: [`tools/map-critic/`](../../../tools/map-critic/README.md); how to run a round: the `map-critic` skill.

**Why.** The user (chat, 2026-12-28): "I would love to build sort of agent driven workflow that can iterate on maps and identify and fix these types of flaws, because it seems like something that's should be within your capabilities".

**Rejected.**
- Subagents as critics: they are handed the project's notes, the user's complaints among them.
- A doubter that weighs taste: it excused the very bench the user had complained about.
- Mending single lands by hand: the next land has the flaw again.

**Record.** First round: [exploration](../../explorations/2026-12-28-first-round-of-map-critics.md). First rules it changed: [the roadside](2026-12-28-roadside-things-have-a-reason.md) and [half bridges](../code/2026-12-28-no-bridge-over-half-a-river.md).
