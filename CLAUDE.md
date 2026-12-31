# CLAUDE.md

## What this repo is

A design sandbox for a cooperative spellcasting game inspired by Magicka, plus the game itself (Wizard Sim). The design writing and review pages decide what the game should be; `game/` builds it. The game is public at https://magnevan.github.io/wizard-sim/ (repo https://github.com/magnevan/wizard-sim), deployed on every push to main, so keep main working. It's still early: ideas matter more than polish.

Start at `docs/start-here.md`. Implemented controls, rules, rooms and netcode: `docs/current-state.md` (a short index; one page per area in `docs/current-state/`). Active reviews: `docs/work-in-progress.md`. What the game is trying to be: `docs/vision.md`; read it before proposing or judging a mechanic, and when an idea conflicts with a pillar, say so plainly rather than bending the pillar.

Every agent works by the `CLAUDE.md` files, Codex included: `AGENTS.md` only points here, so rules and skills are never copied for another agent. why: code/2026-12-28-one-set-of-agent-rules

## Layout

- `docs/vision.md`: design pillars and open questions. Changes slowly, only when the user agrees.
- `docs/presentation/art-direction.md`: what the game looks like. Read it before drawing, prompting or modelling anything, and check new looks against it.
- `docs/tasks.md`: how work is tracked. Threads (ordered lines of work) live in `docs/threads/`, loose discoveries are GitHub issues on magnevan/wizard-sim, and memory holds working preferences only.
- `docs/current-state.md`: playable behaviour; links to code and data for exact values.
- `docs/decisions/`: one record per decision: `design/` (the user decides: anything a player would notice) and `code/` (agents write them as they build; the user can veto). `README.md` says how; `log.md` is the closed log up to 2026-11-30.
- `docs/explorations/`: dated brainstorms, playtests and review records (`YYYY-MM-DD-topic.md`). `docs/ideas/`: one file per mechanic idea from `_template.md`, with a status (`raw` → `developing` → `prototyping` → `adopted` / `parked` / `rejected`).
- `docs/world/` (living setting pages; `elements.md` holds each element's essence), `docs/campaign/` (how segments get made; `canon.md` lists the story facts the user approved, so read it before writing story), `docs/reference/` (Magicka and other games; recalled facts marked *(unverified)*), `docs/archive/` (old records).
- `tools/`: review pages and scripts; `tools/CLAUDE.md` is the index. **Feedback lives in artifact dbs**: read the review's artifact before working on it; keep individual ratings in the review record and promote accepted decisions to the owning topic.
- `game/`: the real game, in 3D (Three.js) since the pixel game was retired on 2026-11-30. Its `README.md` (run, determinism rules, index of `game/docs/`) and `CLAUDE.md` cover checks and rules; commands are in `game/docs/commands.md`; rooms and keys are in `docs/current-state.md` and the Esc menu (`game/packages/client/src/menu.ts`).
- `prototypes/`: self-contained one-question prototypes (`prototypes/README.md`).

## Working here

**Worktrees:** settle where to work and what happens after at the start, while the context is warm.
- Before the first edit, unless the task already says, ask both in one AskUserQuestion. *Where:* a new worktree off main (recommended), an existing worktree by name (only if no other session is editing it), or no worktree (read-only answers). *After:* remove once merged (recommended), or keep (`git worktree lock --reason "keep: <why>"`). Keep reading and planning while the question waits.
- `tools/prune-worktrees.mjs` runs at every session start and removes worktrees that are clean, merged, idle for 24 hours and not open in a session. A finished session needs no clean-up, so never ask about it at the end.
- **Disk:** the laptop's disk is tight. `tools/disk-tidy.mjs` runs at session start too: old `game/shots` files and Chrome temp profiles go. Headless renders wait for one of two machine-wide slots. Source meshes (Meshy downloads, `fit.py` output, their textures) live outside git, and out of its history since 2026-12-21, in the folder `python tools/kit/sources.py` prints. Git's automatic gc is off: `node tools/git-gc.mjs` packs by hand when there's room. why: code/2026-12-16-disk-budget
- If you merge your own branch before you finish, leave with ExitWorktree (`remove`) as your last step. The final report names the branch and whether it's merged.

**Tasks:** when resuming a line of work, read its `docs/threads/` file first and update its status line and Next list as you go. File anything outside the current task with the `file` skill rather than fixing or forgetting it. List issues by label or search, titles only (`--json number,title`); never dump the backlog. Before opening a PR, search the open issue titles for what it touches, even when no issue started the work: put `Fixes #n` in the PR body for each issue it finishes, and comment on any it finishes only in part. How: `docs/tasks.md`, "Keeping it current".

**Usage:** the plan's usage is shared by every session, so spend it where it shows.
- **One task per session**, and each story or feature is a task of its own. When the task is done, write where things stand in its `docs/threads/` file or issue and let a fresh session take the next one. Don't stop in the middle of a task because the context is growing: a fresh session starts at over 100k tokens and has to read its way in again. Past about 300k, hand over at the next natural break. A helper that has been idle for over an hour with more than about 200k tokens isn't woken for a new round; brief a fresh one.
- **Sonnet wherever it's enough.** When work goes to a session or helper, mechanical edits, lookups, renders, wiring, routine fixes and reviews of small diffs go to Sonnet (`model: "sonnet"`) with a short brief. **Opus** is for leads, design writing and direction calls, tricky debugging, reviews of large or risky changes, and visual judgment (look checks, visual builders and reviewers, the playtester).

why: design/2026-12-30-hand-over-when-the-task-ends

**PRs:** the user's standing rule: an agent that opens a PR gets a fresh-eyes review (a reviewer that didn't write the code), fixes what it finds and merges once CI is green, without asking the user again. Deploying to the public page is covered: it has no players yet. A PR that changes how the game looks also passes a look check first: game-camera stills, zoomed in, judged by the map lead when one is running, else by a visual reviewer (stills only) beside the code reviewer. A PR with a new or changed move also passes the motion check, by the steps in `tools/motion-check/README.md`, before the user sees the move. The reviewer's findings, and what was fixed, go on the PR as one short comment, so the review can be read later. Generated files are collapsed in GitHub's diff (`.gitattributes`), so review the hand-written change. why: design/2026-12-15-merge-on-green

**Merging:** GitHub merges a PR by itself once its checks are green, so nobody stays awake for it. In this order:
1. Finish the review, and the look and motion checks where they apply; push the fixes and put the review's comment on the PR. GitHub can't see whether any of that happened, so never switch auto-merge on before it. Look at what main got meanwhile (`git fetch`, `git log HEAD..origin/main`): two PRs that are green apart can break together.
2. Switch it on: `gh api -X PUT repos/magnevan/wizard-sim/pulls/<n>/ccr/auto_merge -f merge_method=squash` in a cloud session, `gh pr merge <n> --auto --squash` elsewhere. If GitHub refuses, look at the status `ready to merge` on the PR's newest commit: green, merge by hand; not green or not there, wait for the checks and merge by hand as before.
3. Stop watching the PR (`unsubscribe_pr_activity`) and tell the user once that it merges by itself. With other work left, carry on with it. Otherwise set one look back, about 45 minutes on (`send_later`), and end the turn. A session without those tools checks once before it finishes. Merged by then: close the thread without a message. Red, in conflict or stuck: fix it, and start again from step 1 if the fix changed the code.

Need more commits after step 2? Switch it off first (`-X DELETE` on the same address, or `gh pr merge <n> --disable-auto`). why: design/2026-12-30-github-merges-by-itself

**Pictures on PRs:** every PR shows its change in the description, before and after where there is a before; the `Pictures` check fails without one, and a red check isn't merged. One command, from any session: `node tools/pr-pictures/add.mjs --before <still> --after <still> --caption "<what to look at>"` (or `<still>="caption" ...`); `--print` gives the markdown for a PR you're about to open. Adding pictures to an open PR doesn't run the slow checks again. Don't write picture links by hand, not even to a picture already in the repo: they can arrive broken. With nothing to show, write a line `No pictures: <why>` instead. If the PR touches files that draw the game, ask the reviewer whether that's right and only then end the line with `Reviewer agreed.` Merge with squash, so the pictures stay out of main. why: design/2026-12-22-pictures-on-prs

**Fights to show the user:** share one as a playable recording, which they found better than a video (`npm run recording`, then `npm run clips -- add`, and `npm run clips -- share "<title>" <clip>.<n> ...` for a link that offers just the fights you mean, all from `game/`; `game/docs/commands.md`). Any session may add clips to the `clips` branch with that command, and changes it no other way. Everything on it is public. why: code/2026-12-30-recordings-are-replays

**Tests on the laptop's graphics card:** queue them (`node tools/laptop/queue.mjs add <job.json>`, `tools/laptop/README.md`) rather than driving them through a session there: the WiFi drops. The laptop runs them when nobody uses it. The `laptop` branch is changed only by that command, from any session, and is public. why: code/2026-12-31-laptop-tests-wait-in-a-queue

**Merging main:** generated files (rooms, kit scene JSON, stone layouts, `rooms.gen.ts`; `merge=generated` in `.gitattributes`) don't conflict once the driver is registered in your clone (`node tools/merge-generated.mjs --install`, once): the merge keeps this branch's copy. Then run `node tools/regen.mjs` (about 5 min; `--scenes a,b` for less) and commit what it rebuilt. Never hand-merge a generated file. why: code/2026-12-21-regen-after-merge

**Docs:** keep them current as you work (`docs/maintaining-the-vault.md`).
- A design decision: update its owning note and write its record in `docs/decisions/design/`. A non-obvious code choice (trade-off, constraint, rejected alternative): its record in `docs/decisions/code/`, same commit. If it changes how fights go, tag it `fights: [...]` (`docs/decisions/README.md`), so old ratings show what changed since; the `Fights` check asks for the tag, or for a line `No fights changed: <why>` in the PR. Rejected ideas keep their rationale in the exploration or record.
- `docs/work-in-progress.md` lists only reviews the user is doing now.
- **One home per fact:** change the owning source and update or link any summary in the same change. Numbers come from `game/packages/sim/src/config.ts`, never memory or an older doc. Panels: F2 Tune, F3 Tools, F4 Stats, F7 Profile, F9 report.
- **Indexes in the same commit:** a new exploration gets its row in `docs/explorations/README.md` (one table, date order). Decision records need none: `node tools/docs-check/decisions.mjs` checks them and writes a list for your own use, `docs/decisions/index.md`, which isn't committed. why: code/2026-12-27-decisions-list-not-committed
- Before a docs commit, `node tools/docs-check/check-links.mjs` must report 0 broken links. A finished overnight list is `git mv`ed to `docs/archive/`.

## Conventions

- **Buildings aren't Meshy models.** Houses, barns, towers and halls are made with the building system (`tools/kit/buildings/`, the map editor's building mode), also when they're only scenery and also as a first version. Meshy is for props, characters and set pieces that aren't buildings. For the rare building that the system really can't make, write why under "exceptions" in `tools/kit/big_models.json` before asking Meshy; the PR's reviewer judges the reason. Scripts refuse the rest before credits are spent, and CI fails. why: design/2026-12-26-buildings-from-the-building-system
- Lead with the player experience: how it feels in the hands, and what a co-op partner sees or does. Implementation comes later.
- Name the trade-off: every added axis of spell input costs finger complexity and readability.
- Explore before prototyping; the user prefers the design question clear first.
- Subagents re-read context and report back, so they pay off only for wide work: a search sweep across many folders or a mechanical check over many files goes to one subagent with `model: "sonnet"`, briefed once, returning a short result. A lookup of a few files, or checking your own change, you do directly. Which model: "Usage" above.
- Stack (decided 2026-11-04, drawing moved to Three.js with the 3D port): our own deterministic TypeScript sim, rollback netcode (2-tick input delay) over WebRTC, Electron for Steam later.
