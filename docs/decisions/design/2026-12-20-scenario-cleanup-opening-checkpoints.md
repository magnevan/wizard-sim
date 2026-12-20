---
status: accepted
date: 2026-12-20
topic: Menus, UI and onboarding
---
# The grey walk leaves the pickers, and the opening gets checkpoints; the infirmary scenario stays for now

**Decision.** The grey walk (`#district`) is no longer offered in the Esc menu or the landing page (it stays reachable by URL for the walk, frame-cost and shot scripts). `#opening` gains checkpoints `court` and `infirmary` beside its battery ones, so the pickers drop you into the one world at a named place. The dedicated infirmary scenario stays, with its `free` and `lit` checkpoints, until the opening runs the infirmary's lesson ([#349](https://github.com/magnevan/wizard-sim/issues/349)).

**Why.** Issue [#343](https://github.com/magnevan/wizard-sim/issues/343) asked to retire the dedicated-map scenarios in favour of checkpoints on `#opening`. The opening runs only the battery's lesson, so replacing the infirmary now would strand its vines, well and infusion. The user: "I'm worried about leaving the infirmary stuff stranded. Maybe you can keep that scenario there so it doesn't get lost, and create a follow up issue for it. Otherwise you can do cleanup and opening checkpoints."

**Consequences.** Free play already has every element, so the checkpoints unlock nothing. Once #349 lands, the infirmary scenario can go and its checkpoints move to the opening.
