---
status: accepted
date: 2026-12-31
topic: Tools, checks and tests
---
# Tests for the laptop wait in a queue, and it runs them alone

**Context.** Timings on a real graphics card run on the user's laptop. A Claude session there took each step over a live connection, and the home WiFi drops, so two timings lost a night. The user asked for tests that "can be queued up and work autonomously except to receive work and report results", and whether they can be batched.

**Decision.** Jobs and results are files on the repository's `laptop` branch (`tools/laptop/queue.mjs`), and a Windows task starts a small runner every 5 minutes (`runner.mjs`). It fetches jobs when there is a connection, and keeps them, the commits and the results on the laptop until there is one again.

- **It starts, works and ends.** Started by the task, it stays in memory only while jobs wait or run. The user chose against the task (2027-01-01: tests start only when they press a button), and then nothing started the runner again once its list had been empty for a moment: two jobs lay unseen for hours on 2027-01-02. So one started by a button stays for 24 hours and looks for jobs every 5 minutes, without the look at the laptop and without keeping it awake while nothing waits. Either way a run cut off by a restart is found and made again at the next start.
- **A run counts only on a quiet laptop:** on mains, untouched for 3 minutes, with no other program using the graphics card, and with the screen on. Windows logged Modern Standby with the lid open on mains, and two runs of one comparison made around then disagreed by more than their errors; whether standby was the cause isn't known. So the runner asks for the screen to stay on while jobs wait or run. All of this is looked at before and all through a run. Whoever comes back gets the laptop: the run stops and is made again later.
- **The user can see it and stop it** (they asked, in case it has a bug): a window of its own program, whose Stop doesn't need the runner to answer. It finds what the runs started by process id and start time, never by name; a program counts as another's child only if it is younger, since Windows gives ids out again.
- **The screen is black while a run goes.** The laptop's own screensaver takes about 12% of the graphics card, so it is held off during runs (the user's choice, over losing long runs to it) and given back by whichever of the runner, its look at the laptop or the window is still alive.
- **The user chooses when** (they asked for it after the first evening): off, only when nobody is at the laptop, or also beside their own work, since writing hardly draws. Whether it hardly shows in the times isn't measured, so results made that way carry a mark, and a job can say `alone`. The window names what waits, with times from earlier runs of the same script.
- **Off can wait for the run that goes** (asked for on 2027-01-01): it then finishes beside the user, as if they had chosen so, since the press itself touches the laptop. For the same reason somebody who comes back has about half a minute more before the run is stopped, to reach the button. It ends after the run, not the whole job, which may have an hour left.
- **Builds are made on the laptop.** A built client is 199 MB (2026-12-31), while a patch's commits are small and need the connection for a moment only. One worktree is moved from commit to commit; built clients are kept by commit, so jobs with the same base share it.
- **A job names a commit and one of the game's scripts,** never a shell command, and the commit must be on a branch of the repository when it is queued (the branch may be merged and deleted while the job waits): anybody can put a commit in reach of a public repository through a fork. Whoever can push to the repository can still run code on the laptop with this, as they already could through any script that the user runs from main.
- **The branch is one commit, written anew,** as the `clips` branch is, since a history would keep every result. It is public, so the reason why the laptop isn't free stays in its own log.

**Rejected.**
- *A Claude session on the laptop that starts a script which outlives it:* it still needs the connection to begin, and each thread writes its own.
- *A GitHub Actions runner on the laptop:* GitHub advises against one for a public repository, because a fork's pull request can run code on it. It also needs its connection all through a job.
- *Clients built in the cloud and downloaded:* 199 MB each over the WiFi that is the problem.
