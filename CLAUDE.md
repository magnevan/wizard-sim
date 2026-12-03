# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A design sandbox for a cooperative spellcasting game inspired by Magicka, plus the game itself (Wizard Sim). The design writing and review pages decide what the game should be; `game/` builds it. The game is public and playable at https://magnevan.github.io/wizard-sim/ (repo https://github.com/magnevan/wizard-sim), deployed on every push to main, so keep main working. It's still early: ideas matter more than polish.

Start at `docs/start-here.md`. For implemented controls, rules, rooms and netcode, read `docs/current-state.md`. For active reviews, read `docs/work-in-progress.md`.

The source of truth for what the game is trying to be is `docs/vision.md`. Read it before proposing or judging a mechanic. When an idea conflicts with a pillar, say so plainly; don't quietly bend the pillar.

## Layout

- `docs/vision.md`: design pillars and open questions. It changes slowly and only when the user agrees.
- `docs/tasks.md`: how work is tracked. Threads (ordered lines of work) live in `docs/threads/`, loose discoveries are GitHub issues on magnevan/wizard-sim, and memory holds working preferences only.
- `docs/current-state.md`: playable behavior. Update affected summaries when implementation changes and link to code and data for exact values.
- `docs/archive/`: old worklogs, kept as records.
- `docs/world/`: living pages about the setting, edited as it changes (unlike explorations). `elements.md` holds each element's essence, which informs both the world and the spells.
- `docs/campaign/`: how campaign segments get made (`README.md`, stage by stage), one folder per segment, and `canon.md`, the one page saying which story facts the user has approved. Read `canon.md` before writing story; everything not in its Approved section is an option.
- `tools/`: the review pages and scripts. Each review page keeps its feedback in its artifact db; what each tool is, and its collections and doc ids, are listed in each tool's README (`tools/CLAUDE.md` is the index).
- `docs/reference/`: notes on Magicka and other reference games. Facts recalled from memory are marked *(unverified)*.
- `docs/explorations/`: dated brainstorms, playtests and review records (`YYYY-MM-DD-topic.md`). Link an explicit replacement when an exploration is superseded.
- `docs/ideas/`: one file per mechanic idea, written from `docs/ideas/_template.md`. Each has a status: `raw` → `developing` → `prototyping` → `adopted` / `parked` / `rejected`.
- `docs/decisions/`: decision records, one file each: `design/` (the user decides: anything a player would notice) and `code/` (agents write them as they build, accepted at once, the user can veto). `decisions/README.md` says how and holds the generated index; `log.md` is the closed log of everything up to 2026-11-30.
- **Feedback lives in artifact dbs.** Read the relevant artifact for the review in progress when its feedback is available. The root `README.md` lists the published reviews. Keep individual ratings in the review record and promote accepted decisions and reusable guidance to the owning topic.
- `game/`: the real game (engine phase, from 2026-11-04). The game is 3D (`index.html`, `client/src/main3d.ts`; [port to 3D](docs/threads/port-3d.md)); the pixel game was retired on 2026-11-30 (git history has it). Its rooms: the courtyard (`#court`, key 8, where it starts), the infirmary (`#infirmary`, no key) and the practice ground (`#practice`, key 1); `?room=<id>` works too. The Esc menu's scenario registry (`client/src/scenarios.ts`) switches between them in place, and the menu's Controls list (`client/src/menu.ts`) has the keys. The sim also keeps the Sanctum (the golden run's room), Survive, the battery, the drill yard and the terraces with their maps and tests, but they have no 3D view yet. Its own `README.md` and `CLAUDE.md` cover the commands, the determinism rules and milestone 1.
- `prototypes/`: each prototype is self-contained in `prototypes/NN-short-name/` and has its own README covering the question it answers, how to run it, and what we learned. See `prototypes/README.md`.

## Workflows

Project skills live in `.claude/skills/`:
- `brainstorm`: a structured ideation session on a topic. It writes an exploration doc and/or idea files.
- `prototype`: turns an idea into a minimal playable test of one specific question.
- `file`: "file that" files a discovery as a GitHub issue in one call, then goes back to the work at hand.
- `prune-comments`: sorts every comment in one slice of the game code; history moves to decision records, excuses become `hack: #n` notes with issues, and `scripts/comments.mjs same-code` proves no code changed. `npm run check:comments` is its ratchet.
- `triage`: Sonnet labels the issue inbox, links files, closes duplicates and flags possibly obsolete issues with `recheck`.
- `shader-art-coding`: a third-party GLSL library and guide (noise, water, SDFs), on trial. It's written for Shadertoy; `UPSTREAM.md` in its folder says how to adapt it to our Three.js `onBeforeCompile` shaders.

**Worktrees:** settle where to work and what happens after at the start, while the context is warm; never later.
- Before the first edit, unless the task already says, ask both in one AskUserQuestion. *Where:* a new worktree off main (recommended for game and docs work), a new one off court-kit (the 3D/kit line), an existing worktree by name (only if no other session is editing it), or no worktree (read-only answers). *After:* remove once merged (recommended), or keep (`git worktree lock --reason "keep: <why>"`). Keep reading and planning while the question waits.
- Removal is `tools/prune-worktrees.mjs`, run in the background at every session start (`.claude/settings.json`). It removes a worktree only when it's clean, merged into another branch, untouched for 24 hours and not open in a running session, and saves its ignored non-build files to `.claude/worktree-leftovers/`. So a finished session needs no clean-up message, and never ask about clean-up at the end.
- If you merge your own branch before you finish, leave with ExitWorktree (`remove`) as your last step. The final report names the branch and whether it's merged yet.

**Tasks (docs/tasks.md):** when resuming a line of work, read its `docs/threads/` file first and update its status line and Next list as you go. When you notice something outside the current task, file it with the `file` skill rather than fixing it or forgetting it. List issues by label or search, titles only (`--json number,title`), and never dump the whole backlog. Fixing commits say `Fixes #n`.

## Keeping the docs current

The user wants Claude to actively maintain the docs and keep the process on track:
- When a design decision is made, update its owning note and write its record in `docs/decisions/design/`. When you make a non-obvious code choice (a trade-off, a constraint, a rejected alternative), write its record in `docs/decisions/code/` in the same commit. Record substantial brainstorms, tests and feedback in dated explorations. Edit the pillars in `vision.md` when the user changes them. See `docs/maintaining-the-vault.md`.
- Keep rejected ideas and their rationale in the related exploration or decision record.
- Keep `docs/work-in-progress.md` focused on reviews the user is doing now. Remove each review from the list when it ends.
- Don't jump to prototyping before the design question is clear; the user prefers to explore first.

## Keeping it tidy (checkable rules)

These came out of the 2026-11-12 repo audit; each one is a mess that audit had to clean up.
- **Indexes in the same commit.** A new exploration gets its row in `docs/explorations/README.md` (one table, date order, no blank lines or bullets inside it). A new decision record is indexed by running `node tools/docs-check/decisions.mjs`.
- **One home per fact.** Update the owning source when rooms, keys, commands or rules change. Update any affected summary in the same change or link it to the owning source. Add a superseded pointer to related ideas when a decision changes their status.
- **Check before you write a key or number in a doc.** Panels: F2 Tune, F3 Tools, F4 Stats, F7 Profile, F8 report (no help panel yet). Numbers come from `game/packages/sim/src/config.ts`, not from memory or an older doc.
- **Links:** `node tools/docs-check/check-links.mjs` must report 0 broken links before a docs commit.
- **Snapshots:** after changing a source, re-sync its copies or record the drift in the copy's README: `tools/survive-review/copy.js` (Survive's numbers), `tools/sound-gallery/engine.js` and `bank.js` (`npm run sound-gallery`). The review pages also copy small helpers between them (`core.js`, `fx.js`, `pixel.js`, `stage.js`): before editing one, find its other copies and change them together.
- **Finished lists move out.** An overnight list whose items are all done is `git mv`ed to `docs/archive/`.

## Conventions

- Lead with the player experience: what does it feel like in the hands, and what does a co-op partner see or do? Engine or implementation detail comes later.
- Name the trade-off. Every added axis of spell input costs finger complexity and readability. Say what an idea costs, not only what it adds.
- Prototypes answer exactly one question and are allowed to be ugly. Don't build shared engine code across prototypes until at least two prototypes need it.
- For search sweeps, file hunts and mechanical checks, launch subagents with `model: "sonnet"`; keep the default model for design writing and reviews.
- Tech stack (decided 2026-11-04): PixiJS v8 for drawing, our own deterministic TypeScript sim, rollback netcode (2-tick input delay) over WebRTC, Electron for Steam later. Prototypes may still use plain Canvas2D.
