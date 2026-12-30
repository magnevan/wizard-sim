# Tasks: threads and the backlog

How work is tracked between sessions. Decided 2026-11-21 ([exploration](explorations/2026-11-21-task-management.md)).

There are three homes, one for each kind of work:

| Kind | Home | Example |
|---|---|---|
| A thread: an ordered line of work with a clear next step | `docs/threads/<name>.md` | the opening's beats, the weapons' movesets |
| A loose discovery: noticed now, dealt with later | a GitHub issue on [magnevan/wizard-sim](https://github.com/magnevan/wizard-sim/issues) | "the maul clips the robe at the end of the swing" |
| How Claude should work | Claude's memory | "build optimistically" |

Reviews in progress are listed in [work-in-progress.md](work-in-progress.md), which also links each active thread.

## Filing an issue

You can file with no Claude usage left:

- **From the game: F9** (or Esc › Resume › Report a problem). Write one line and press **GitHub issue**. A new GitHub issue opens with the room, the checkpoint, the build's commit and the Stats panel's rows filled in. The frame is on your clipboard: press Ctrl+V on the page to attach it, then Submit. **Send** (Enter) instead puts the report, with a recording of the match, in the [reports inbox](../tools/reports-inbox/README.md).
- **From GitHub:** New issue › Note. Only the title is required.
- **In a session:** say "file that" (or "file: ..."). The `file` skill files it in one call and goes back to the work at hand.

What you write stays as you wrote it. Nobody rewrites the body. Triage and investigation add comments.

## Labels

- `inbox`: filed and not yet triaged. Every new issue starts with it.
- Kind: `bug` (works wrong), `polish` (works, but looks, sounds or feels off), `idea`.
- Area: `area:animation`, `area:art`, `area:sound`, `area:story`, `area:gameplay`, `area:ui`, `area:tools`, `area:net`.
- `from-game`: filed with F9's GitHub issue button.
- `recheck`: may be obsolete; check against the current game before working on it.

## Triage

The `triage` skill runs on Sonnet when you ask for it, in batches. For each `inbox` issue it:
- adds kind and area labels;
- links the likely files;
- closes duplicates (pointing to the issue kept);
- checks whether commits since the filing commit touched the area, and if so adds `recheck`.

It writes what it finds as **one comment**, starting `Triage <date> at <commit>:`, and removes `inbox`. It doesn't investigate causes; the agent that picks the issue up does that against the code as it is then.

## Keeping it current

- Every issue carries the commit it was filed at (the F9 body, or the `file` skill's footer).
- Whoever looks at an issue leaves a dated comment: `Checked <date> at <commit>: still happens / obsolete because ...`.
- A PR that finishes an issue says `Fixes #n` in its body, so the issue closes on merge. Repeat the word for each issue: `Fixes #1, fixes #2`.
- Work that didn't start from an issue often finishes one anyway. Before opening the PR, search the open titles for two or three key words: `gh api -X GET search/issues -f q='repo:magnevan/wizard-sim is:issue is:open in:title <word>' --jq '.items[]|"#\(.number) \(.title)"'`, one search per word. For an issue the work finishes only in part, comment what remains instead.
- Work that lands without a PR (a history rewrite, a setting, an artifact) closes its issues by hand, with a comment linking the record.
- An issue made obsolete by other work is closed as **not planned**, with a comment naming the commit or thread that made it so.
- When a thread finishes a step, its agent lists the open issues in that area (`gh issue list --label area:<x>`) and comments on or closes the ones the work affected.

## Rules for agents (context cost)

- Never list the whole backlog unfiltered or with bodies. Search by label or keyword and list titles only, for example:
  `gh issue list -R magnevan/wizard-sim --label area:animation --json number,title,updatedAt,labels`
- Open an issue's body (`gh issue view <n> --comments`) only when picking it up or triaging it.
- Thread files stay short: a status line, the next steps, and links to where the details live. A finished step shrinks to one line. Long as-built notes go in the thread's exploration.
- Memory holds working preferences only. Project state goes in a thread file or an issue, where the user can see it.

## Threads

A thread file has this shape:

```
# <Thread name>
Status: active | paused | done · Last touched: <date> at <commit>
Record: <the exploration(s) with the detail>

## Where it stands
2 to 5 lines.

## Next
- [ ] the next step
- [ ] ...

## Done
- <date> one line per finished step (commit)
```

Start a thread when a line of work will run across sessions. When it's done, `git mv` it to `docs/archive/` and remove its line from work-in-progress.md. The current threads are listed in [threads/README.md](threads/README.md).

## Agent pipeline

Started 2026-12-14 at the user's request: an orchestrating session watches the issues, and subagents triage, fix, review and merge. Labels carry the state, so two agents never work the same issue.

| Label | Meaning | Set by |
|---|---|---|
| `agent:ready` | Fixable without a design call and without a GPU (headless checks can verify it). Queued. | triage |
| `agent:needs-you` | Needs a decision only the user can make: something a player would notice, a cost in money, or a step that can't be undone. Agents stop here. | triage, coder |
| `agent:needs-gpu` | Needs a real GPU or a hands-on playtest to fix or verify. | triage, coder |
| `agent:working` | Claimed by one coding agent; its claim comment names the branch. | orchestrator, at dispatch |
| `agent:review` | PR open (`Fixes #n`); waiting for the reviewer agent and CI. | coder |
| `agent:changes` | The reviewer asked for changes; the coder picks it up again. | reviewer |
| `agent:failed` | An agent gave up; its comment says why. A person looks next. | any agent |
| `agent:hold` | The user's veto, on an issue or a PR. Agents never touch it. | the user |

Rules:
- **One dispatcher.** Only the orchestrator moves an issue to `agent:working`, and only if it has `agent:ready` and none of `agent:working`, `agent:review`, `agent:changes`, `agent:hold`. Two coders at a time, each in its own worktree with its own `PREVIEW_PORT`.
- **Branch and PR.** The coder works on `claude/issue-<n>`, runs the checks in `game/CLAUDE.md`, and opens a PR whose body says `Fixes #<n>`, labelled `agent:review`. It comments on the issue when it claims and when it opens the PR.
- **Review.** A separate reviewer agent reads the diff against the issue and the repo's rules. It approves with a comment, or labels `agent:changes` with a list.
- **Merge.** When the reviewer approved, the orchestrator switches on auto-merge (root `CLAUDE.md`, "Merging"), and GitHub squash-merges once every check is green. `agent:hold` on the PR stops it, also after that: the status GitHub waits for stays unready while the label is on.
- **Scope.** Agents fix only what the issue asks. Anything else they find gets filed with the `file` skill. A fix that turns out to need a design call goes to `agent:needs-you` with the question, not a guess.
- PRs without an `agent:*` label belong to other sessions; the pipeline leaves them alone.
- **Logistics never need the user.** Work waiting on an unmerged branch, a missing PR, a stale branch, a code-only trade-off (record it in `docs/decisions/code/`) or a re-measure is the agents' to sort out: land or port the branch, decide and record, or use `agent:needs-gpu`. A question the user already answered is not asked again; carry out the answer. Each `agent:needs-you` comment asks one question in plain words, with the options. (The user, 2026-12-18.)
