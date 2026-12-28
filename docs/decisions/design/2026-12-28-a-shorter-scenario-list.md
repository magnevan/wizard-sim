---
status: accepted
date: 2026-12-28
topic: Menus, UI and onboarding
supersedes: [design/2026-12-22-scenario-list]
---
# A shorter scenario list

**Decision.** The list has two groups. The game: the opening, a wide land, a road nobody has walked, Survive, the practice ground. Tests: enemies and packs, the barrow, one fight in three lengths, glass and portals, the first trip. Every scenario is one row with one line of text; its checkpoints are folded away behind a button. Off the list, still open by link: the practice drum, Guard the flame, Your own ice, the camp in the wilds, the second to sixth road, the buildings yard.

**Why.** The user: "It's so long it's hard to find stuff. We should make stuff like the opening with all the checkpoints collapsable, separate out ad hoc test from the core stuff (opening, wilds) and get rid of outdated test scenarios". Which ones are outdated was Claude's reading: a test goes once the game has what it tried. The drum, the flame and the ice are stops in the opening now; the camp and the five prepared roads are what the random lands deal; buildings stand everywhere.

**Consequences.** The rooms stay in the game, because tests, still scripts and the opening's own code use them, and a prepared road is where you go when no random land can be loaded. A new test room gets one row under Tests, and `hidden` when its idea is in the game.
