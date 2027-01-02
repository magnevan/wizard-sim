# Tests on the user's laptop, in a queue

Some tests need the laptop's graphics card. Any session queues them here; the laptop fetches them when it is online, runs them one after another without a connection while nobody uses it, and sends the results when it is online again. No Claude session runs on the laptop for it. why: [code/2026-12-31-laptop-tests-wait-in-a-queue](../../docs/decisions/code/2026-12-31-laptop-tests-wait-in-a-queue.md)

## Queue a job

Push the commits first, then write the job and add it, from any clone:

```json
{
  "title": "PR 1307: pixel cost before and after",
  "builds": { "old": "c4db9358", "new": "claude/some-branch" },
  "steps": [
    { "at": "new", "run": ["scripts/pixel-cost.mjs", "builds", "{old}", "{new}"], "keep": ["shots/pixel-cost"] },
    { "at": "new", "run": ["scripts/pixel-cost.mjs", "parts", "--dist", "{new}"], "minutes": 60 }
  ],
  "rounds": 2
}
```

`node tools/laptop/queue.mjs add job.json` prints the job's id; then `list`, `show <id> [--to <dir>]` and `cancel <id>`.

- **title**: what the user reads in the window on the laptop, so say in plain words what is tested; about 55 letters fit.
- **builds**: a name for each commit (a branch works too, and stands for its commit at that moment).
- **steps**: `at` is the commit whose files the script is run from, in `game/`. `run` is one of the game's node scripts and its arguments. `{old}` becomes the folder with that commit's built client. `keep` names folders under `game/shots/` whose new pictures and data come back (up to 20 MB a job). `minutes` is when it is stopped (45); `about` is how many minutes you think it takes, for the window's estimate until the same command has run once.
- **rounds** goes through all the steps again, so that before and after take turns.
- **alone**: `true` for a job whose times are the processor's, as a load: it never runs beside the user's work (below), unless they come back and let it finish; then the result says that the laptop was touched, and such times aren't worth keeping.
- **Several patches in one sitting:** queue a job for each. All that wait run back to back, and a build that two jobs share is made once. Compare each patch with the commit it was made from; if they stand on different versions of main, that is a different `old` for each.
- A test that needs a file which an old commit lacks: commit it on top of the old one, on your branch, and queue that.

**The branch is public**, so nothing private goes into a title or an argument. The laptop's home folder is taken out of what comes back, and the user's name.

Nothing wakes your session when a result arrives: look back with `send_later`, further apart each time, and end the turn.

## Read a result

`show` prints each run's output, and `DISTURBED` with the reason when the laptop slept, ran on battery, shared its graphics card or had its screen off, after three tries. Don't draw conclusions from such a run. Told, but no reason to run again: a touch of the mouse, the lock screen, and `somebody touched the laptop meanwhile`, when the user chose that tests go on beside them: it says in how many looks, and one may be a bumped table. How far times made beside real work can be trusted isn't measured yet, so don't rest a small difference on them.

The ± that a script prints is the spread within one run. Two undisturbed runs of one comparison have differed by 2 ms where each said ± 0.2 (2026-12-31), so use `rounds` before you believe a small saving.

## On the laptop

`node tools/laptop/install.mjs` from a checkout sets it up: a folder beside the main checkout (`magicka-toy-queue`) and a Windows task that starts `runner.mjs` every 5 minutes. With `--no-task`, as on the user's laptop (their choice), only the window's buttons start it. The runner keeps its own copy up to date from main, and begins anew with it when nothing waits.

- It runs only on mains, after 3 minutes without a key or the mouse, when no other program draws much. When somebody comes back it stops its run within about a minute and makes it again later, unless they let it finish (below).
- While jobs wait or run on mains, it asks Windows to leave the screen on, since Windows goes into standby with the screen, also on mains, and timings made then can't be trusted. Left alone without a run, as when another program uses the graphics card, it keeps the screen on for up to 25 minutes after the last touch (the screensaver comes at 30), then lets it go off; `runner.log` names the program. A job that comes when the screen is already off waits until the laptop has been used again. Closing the lid still puts it to sleep. No setting is changed.
- **The screensaver** (ASUS OLED Care, after about 30 minutes) takes some 12% of the graphics card, so nothing is timed under it. `install.mjs hold-screensaver` keeps it off while a run goes, with the screen black but for a dim line that moves. It comes back when the run ends, also when the runner is ended by force. `leave-screensaver` lets it come, and long jobs then take several absences. The user's own setting isn't changed.
- **A small window** shows what runs and what waits, by title and with a rough time from earlier runs (`panel.ps1`), and has four buttons. *Off now* stops everything, also a runner that hangs, since the window is a program of its own, and nothing starts until one of the last two is pressed. *Off after this test* lets the run that goes now finish, also when the user is back, and is then the same as off; the job's other runs stay for later. While a run is only being got ready, it is off at once. *When I'm away* is the usual. *Also while I work* lets tests go on beside writing and reading: no stop when the mouse moves, a black screen only after 5 minutes, and nothing beside a game. Either of these two starts a runner at once, which stays for 24 hours, also when nothing waits, and looks for new jobs every 5 minutes; then, or after a restart of the laptop, a button starts it again. (One that the task started goes when nothing waits.) While nothing waits it lets the laptop sleep as always, and a job that comes then is fetched when it wakes. Closing it while a runner is at work only hides it. The desktop shortcut "Wizard Sim tests" opens it at any time. On battery, where nothing can run, it stays away.
- `install.mjs pause`, `finish`, `resume`, `away`, `along`, `status` (the last lines of its log) and `remove`.
- It stops only programs it started, by their process id, also those that a run left behind.
- Disk: about 1.5 GB for its worktree and packages, and 200 MB for each of up to four builds. Under 8 GB free, nothing runs.

Tests: `node --test tools/laptop/*.test.mjs`; on Windows also `node tools/laptop/stop-check.mjs`, which stops a runner that hangs, and `--saver`, which ends one while the screensaver is held off. `watch.ps1` (the look at the laptop) only runs on Windows: `node <folder>/runner/runner.mjs <folder> --dry` prints what it sees.
