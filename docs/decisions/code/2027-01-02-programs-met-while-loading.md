---
status: accepted
date: 2027-01-02
topic: 3D view
---
# Every shader is asked for its inputs behind the loading screen, not at its first draw

**Context.** About 30 s after the infirmary's Life source is freed the game froze twice for 0.6 to 0.8 s on the laptop, each time beside a shader for a soldier's shield (#888). Played again in software, the longest single draw in that stretch was not of anything new: it was the ball of light that flies out of the well, whose shaders were made behind the loading screen. three asks a program for its log and its inputs (`getUniforms`) when it is first drawn, and the browser answers only when the driver has finished what is queued before the question. In the same frame somebody new had come into view and their shader had just been handed over, in the background, so the question waited for it.

**Decision.** When the warm-up finds all programs ready (`view3d/fx/shader-wait.ts` `programsReady`), it asks each of them for its inputs, 16 to a task. three keeps the answers, so no first draw in play asks again.

**Measured** in software: the two draws of that ball that waited (47 and 205 ms) are gone. The questions take 2 s of a load of 107 s there, for 385 programs.

**On the laptop** (Radeon 780M, 1080p, two runs each of the commit #888 was filed from, main before this and this): a wall that waited at its first draw just after loading (186 ms in one run before, and a shorter one in the other) doesn't wait any more. The two freezes of #888 came in none of the six runs, not in the old commit's either, so nothing shows that this was their cause. What is left just after loading are frames of 150 to 330 ms, before and after alike: people shown after 1.5 s although their shader wasn't ready (#1427). `scripts/life-freezes.mjs` plays the stretch and names what each slow frame waited for.

**Rejected.** Casting the infusion in the effects' rehearsal as well: it would meet these few programs only, and the same wait can happen with any effect, tree or wall that is first drawn while a newcomer's shader is made.

**Consequences.** Programs made in play (newcomers, `fx/first-use.ts`) are still asked at their first draw, and can wait for the next one in the queue.
