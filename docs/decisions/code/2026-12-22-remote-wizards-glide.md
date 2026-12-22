---
status: accepted
date: 2026-12-22
topic: Netcode
---
# A wrong guess about a friend's wizard is a glide on screen, never a jump

**Context.** The user saw a wizard teleport in a two-window test. `game/scripts/net-smooth.mjs` plays such a match and notes where each wizard is drawn every frame. With quick pages, 100 ms of lag or a hidden page it was smooth. When one page froze (a shader compile, a busy machine) its wizard jumped 5 u on the other's screen after 0.7 s and 8 u after 1.5 s. At 10 frames a second it hopped up to 1 u at each turn. Your own wizard could also snap 0.4 u, or run up to 8 ticks past the world and back while the match waited for the frozen page. The pixel game had the same rules, so the 3D port didn't bring this in. What froze in the user's test isn't known: two small drawn windows on their laptop held 40 frames a second with no jump, before the fix as well as after.

**Decision.**
- **A friend we stop hearing from is guessed to walk on for 0.25 s, then to stand** (`WALK_ON`, `packages/net/src/rollback.ts`). It used to walk on for up to a second, all of it to be taken back.
- **A corrected wizard glides from where it was drawn** (`packages/client/src/view3d/corrections.ts`), your own included, up to 12 u off. Over 3 u it used to jump. A small correction eases as before (0.1 s); a big one runs out at 5 times itself a second. A slow page eases at most 0.05 s of it per frame, or two of its frames would be a jump again. A wizard's sprays and beams start where it is drawn. A blink, or a wizard the sim puts elsewhere (a retry spot), still jumps there, and other bodies keep the 3 u limit: after a replay their slot can hold another creature.
- **While the match waits, the picture rests on the world's last step.** The time owed was kept and drawn as up to 8 ticks of movement that never happened.
- **A page that fell behind runs its extra ticks in step with how far behind it is** (`CATCH_UP_S`, `main3d.ts`), not 6 in every frame.
- **A frame's inputs are sent at its end**, not at the start of the next: on a slow page that was a whole frame's more guessing for everyone else.

**Trade-off.** After a freeze a wizard is drawn away from where the sim has it for up to about 0.6 s (longer on a slow page), so a hit can look off for that long, and its legs don't match the glide.

**Rejected.** Easing with no walk limit (the glide after a 1.5 s freeze crosses 8 u). Drawing friends a fixed moment late, from real inputs only: smooth always, but every friend would be late on every link, and a blow would land before it is seen.

**Consequences.** `npm run check:net:smooth` fails when a wizard is drawn more than 2 u past a walk's step in one frame, or on a desync; every PR runs it (`.github/workflows/net-check.yml`). It doesn't draw the 3D picture, so it can't say how often a real machine freezes: `--gpu` does.
