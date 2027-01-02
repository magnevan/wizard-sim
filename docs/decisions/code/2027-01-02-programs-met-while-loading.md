---
status: accepted
date: 2027-01-02
topic: 3D view
---
# Every shader is asked for its inputs behind the loading screen, not at its first draw

**Context.** About 30 s after the infirmary's Life source is freed the game froze twice for 0.6 to 0.8 s on the laptop, each time beside a shader for a soldier's shield (#888). Played again in software, the longest single draw in that stretch was not of anything new: it was the ball of light that flies out of the well, whose shaders were made behind the loading screen. three asks a program for its log and its inputs (`getUniforms`) when it is first drawn, and the browser answers only when the driver has finished what is queued before the question. In the same frame somebody new had come into view and their shader had just been handed over, in the background, so the question waited for it.

**Decision.** When the warm-up finds all programs ready (`view3d/fx/shader-wait.ts` `programsReady`), it asks each of them for its inputs, 16 to a task. three keeps the answers, so the first draw of any of them in play asks nothing.

**Measured** in software: the two draws of that ball that waited (47 and 205 ms) are gone. The questions take 2 s of a load of 107 s there, for 385 programs.

**On the laptop** (Radeon 780M, 1080p, two runs each of the commit #888 was filed from, main before this and this) the gain is small at best. In one of main's two runs a wall waited 186 ms at its first draw just after loading; with this, neither run had such a wait. The two freezes of #888 came in none of the six runs, not in the old commit's either, so nothing shows that this was their cause. Frames of 130 to 330 ms just after loading remain with and without it, from pictures sent to the card and from people shown after 1.5 s although their shader wasn't ready (#1427). One of those waits, about 200 ms for a person of the second model, came in both runs with this and in neither of main's; whether that is chance isn't known. `scripts/life-freezes.mjs` plays the stretch and names what each slow frame waited for.

**Rejected.** Casting the infusion in the effects' rehearsal as well: it would meet these few programs only, and the same wait can happen with any effect, tree or wall that is first drawn while a newcomer's shader is made.

**Consequences.** Programs made in play (newcomers, `fx/first-use.ts`) are still asked at their first draw, and can wait for the next one in the queue.
