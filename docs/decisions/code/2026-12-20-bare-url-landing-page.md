---
status: accepted
date: 2026-12-20
topic: Client and UI
---
# A bare address opens a dev landing page; the game loads only when the URL names something

**Context.** [Issue 342](https://github.com/magnevan/wizard-sim/issues/342): the base URL dropped you straight into the opening, loading the whole game, and the labs and tools were hard to find.

**Decision.** `index.html` runs `client/src/entry.ts`. With no `?query` and no `#anchor` it imports `landing.ts` (the scenario list from `scenario-list.ts`, plus links to the lab pages); otherwise it imports `main3d.ts` as before. A scenario link sets `#<id>` and reloads. The scenario data moved into `scenario-list.ts` with no imports, so the landing page never pulls the sim; `scenarios.ts` re-exports it.

**Why.** Every script and link that names something (`?shot=`, `?timerloop=1`, `#practice`, join links, `?selftest=1`) keeps its game page unchanged, so no test script needed editing. The game rewrites `#<id>` into its address, so a reload in the game stays in the game. The bare page loads four small files.

**Rejected.** A separate `game.html` (every script's URL and the Pages artifact would change); a `?landing=1` option (nobody finds it, which was the complaint).

**Consequences.** Anything that opens the bare root now gets the landing page; give it a query or an anchor. The lab links work on the dev server only (the build has one page) and show greyed in a build. The page is temporary, to be replaced by the campaign map ([scenarios.ts](../../../game/packages/client/src/scenarios.ts)'s own note).
