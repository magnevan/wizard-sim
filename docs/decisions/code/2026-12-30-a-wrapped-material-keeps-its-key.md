---
status: accepted
date: 2026-12-30
topic: 3D view
---
# A material whose shader change is wrapped keeps the key it had

**Context.** In a cold playtest of the evening class, the hill's crystal, the timetable and Vidar's staff turned bright red in the middle of the last fight. Read out of the running page, all of them were drawn with the program of the goblins' bodies, the one that tints a body when it is hurt. Three shares a program between materials with the same key, and its own key is the text of `onBeforeCompile` *when it is asked*. The wrappers that add the mood's light, the clouds' shade or a fade took `customProgramCacheKey.bind(m)` and then put their own function in: from then on that key was the wrapper's text, the same on every material without a key of its own. Which of them won came down to which was compiled first in each set of lights, so it changed as a light came on. The river gravel's cut-outs on the earth steps (2026-12-27) were the same fault.

**Decision.** Every wrapper takes the key through `programKey(m)` (`client/src/world/program-key.ts`) before it puts its change on: a material's own key if it brought one, else the text of the change it has now. `test/program-key.test.ts` holds it for `moodLit`.

**Why not a key on each material instead.** Five files set a shader change without one, and each new one would have to remember. The wrapper is the one place where it goes wrong.
