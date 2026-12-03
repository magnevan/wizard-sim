---
status: accepted
date: 2026-12-03
topic: Tools, checks and tests
---
# A frame profiler built on marks in the code, and benchmarks made from recordings and scripts

**Context.** The user asked for tools to find and reduce what drops frames: what each part of the code costs per frame, and a way to replay play (many enemies, spell effects) so heavy moments can be measured again after a change. What existed: `perf:3d` (one still scene's weight), `perf-sim` (the sim alone in node), `fps:lab` (a lab page's frame rate), the fps counter, `?perf=1` frame times. None said which part of a frame took the time, or measured a fight.

**Decision.**
- **Marks, not only a sampling profiler.** `profiler.ts` keeps named nested scopes (`prof.begin`/`end`), counters and GPU timer queries per frame, in registries so marking builds no strings and makes no garbage; off, each call returns at once, so the marks stay in the code. A sampling profile (CDP, `--cpuprof`) is offered beside it: it sees every function, but its numbers are spread over the whole run and can't tell one frame's spike from the average.
- **The sim carries no marks.** It must stay pure (`purity.test.ts` bans `performance`), so the profiler times `step()` whole and the CPU profile, mapped through the build's source maps, names the sim's functions (`dijkstra` in `nav.ts`, for one).
- **Benchmarks are files of one format** (`bench.ts`), two kinds. Recordings are a world snapshot plus every tick's inputs (the sim's replay layout), so a moment of real play can be measured again; anything that changed the world between steps (a Tools panel cheat) is found by comparing the world's hash before each step with the one after the last, and kept as a keyframe snapshot, so cheats needn't be replayed. Scripted benches (ops, held enemies, scripted casters) carry no snapshot, so they survive changes to the sim's state; they are the long-lived ones in `game/bench/`.
- **Scripted fights use demo.ts's casters, not the bot.** `bot.ts` assumes the Sanctum's arena centred on 0, 0: in the court and the practice ground it walks for an edge and rarely casts.
- **A bench frame is one tick, drawn on the sim's clock, with the GPU waited on.** Every run then draws the same frames, and a frame's time includes its GPU work (a 1-pixel `readPixels` at its end, `gpu wait`) instead of the CPU running frames ahead. `--nosync` gives the pipelined case.
- **The runner builds its own unminified client with source maps** (`shots/profile/build`), so the CPU profile's function names and files are readable.

**Rejected.** Replaying keyboard and mouse events into the page (timing-dependent: the same keys at a slightly different frame give a different fight; the sim's inputs are exact). Recording only from a room's start (cheats and spawns are how one makes a heavy moment). A per-frame flame chart in the report (the stacked frames and the parts tree answer "which part, which moment"; DevTools reads `--trace` for the rest).

**Consequences.** A recording stops loading once the sim's buffers change shape (it says so); it plays differently once a rule changes (it reports the tick). `prof.begin`/`end` must pair; a scope left open closes with the frame. The `world` render scope's CPU time includes waiting for the GPU when the GPU is behind; the GPU passes' own times are the GPU's share.
