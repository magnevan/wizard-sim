# The netcode scorer

It answers one question: over a slow line, how much of what a friend's page shows has to be taken back? It plays recorded matches (F9 reports) through the real `RollbackSession`, one page per wizard over a pretend link, and compares every page with the match as it really went. A recording fixes everybody's inputs, so every version of the netcode is judged on the same match and the same weather. why: [code/2026-12-28-a-netcode-scorer](../../../docs/decisions/code/2026-12-28-a-netcode-scorer.md)

The recordings are somebody's own play: keep them, and the packs made of them, out of the repository.

## Using it (from `game/`)

```
git worktree add <builds>/build-<commit> <commit>        # the build a report names, with game/node_modules linked in
node scripts/net-score.mjs pack <report.json.gz> --lands <lands> --out <packs> --tree <builds>/build-<commit>
node scripts/net-score.mjs score <packs> --lands <lands> --builds <builds> [--tree <checkout>] [--hands headings] [--every 5]
node scripts/net-score.mjs score <packs> ... --quick <old.json> [--links overseas,awful] --json <new.json>   # a quick look
node scripts/net-score.mjs compare <old.json> <new.json>                  # two scores saved with --json
node scripts/net-score.mjs speed <packs> --lands <lands> --old <checkout> --new <checkout>
```

- `pack` replays the report on its own build, checks it against the hashes the player's page saved, and cuts it into stretches of up to 10 s in which somebody does something. Stretches where no input changes for a second are left out. That also drops a spell held steadily on one spot, which is as easy to guess as standing. Each stretch keeps the recorded world it starts from, so a rule that moves a wizard a little can't add up over a match.
- `score` prints a table, a minute of play each. `--tree` is the checkout whose session (`packages/net`) is judged. The page's own loop around it (how often it sends, how it catches up; `netSteps` in main3d.ts, `flush` in netplay.ts) is a copy in `score.ts`: a version that changes that needs the copy changed too. `--builds` holds the recordings' own builds, whose rules the worlds are played by. `--every 5` takes every fifth stretch, for a quick look. `--window` is how far a page may rewind (ticks).
- `--quick` plays only the fifth of the stretches in which the old version's score had the most to correct: most of the play has next to nothing to undo, so those hold about nine tenths of the undone hits. Compare the result with the old version's full score; only the stretches both have count. It is for trying things out. Fights replay less for nothing than walks do, so `replayed ticks` moves less in it than in the full score, and a version that makes quiet play worse goes unseen: the full score decides.
- `compare` gives the change between two saved scores, with the bounds it lies between if the stretches are drawn again at random. A change whose bounds include 0 may be luck.
- `speed` times two checkouts on the same stretches, each round in a process of its own with the two taking turns. Run it with the old checkout as both first: that is the noise. Nothing else may run on the machine meanwhile.

With one wizard in a recording, a second page watches them: it sees them, and every enemy near them, as a friend would. With more, every wizard's page is scored.

## What it counts

| Column | Meaning |
|---|---|
| friend / others moved | How far (u) corrections moved wizards, and everybody else within 20 u of the recorded wizard. The game draws them as glides (`corrections.ts`). |
| jumps, moves seen | Corrections of 1 u or more, and of 0.1 u or more |
| hits, damage, deaths undone | Shown on the friend's page, but there was no such hit in the match within 0.25 s, or that body wasn't gone then |
| replayed ticks | Run again on the page's own thread; `elsewhere` on any other |
| most in a frame, frames over 3 and 10 | Ticks replayed in one frame. These are work, not time: how many ticks fit in a frame is measured on a real computer. |
| shown after | Frames from the input that called for a correction to the frame that showed it |
| frozen | Seconds the page stood still, waiting |
| wrong guesses | A clue to where the rest comes from, not a score: rounding everybody to 8 directions would make it tiny |

The links are those of the game's Network test section (`far`, `overseas`, `wifi`), a worse one (`awful`: 400 ms, 15% lost) and `dropout` (100 ms, and nothing gets through for the first 2 s of every stretch).

`--json` also holds `hitsLate`, hits first shown by a correction, after their own tick. That one is rough, since hits close together on one body are hard to tell apart.

A score is **refused** when any settled world differs from the match, and a speed when the two versions' worlds differ.

## For whoever tunes against it

- Never traded away: identical worlds, today's input delay (2 ticks), and controls no coarser without the project owner's yes.
- Some recordings are kept hidden for the last check. Don't open or score them while tuning.
- An idea the scores can't judge goes in the list below, with a guess at the gain and what would have to be measured. Don't drop it.

## Can't be scored yet

| Idea or question | Why the score misses it | Rough gain | What would score it |
|---|---|---|---|
| Catching up on another thread | No session does it yet. The counts have room: a session with `away: { ticks, bytes }` fills `elsewhere`, and `shown after`, moves and undone hits show the price of a later correction. | Long rewinds stop costing frames. In quiet stretches one may be up to 180 ticks, 62 to 157 ms with four wizards on a cloud machine. | How fast the other thread runs and what a copy of the world costs, measured on the laptop; then a session that uses it |
| Spreading one rewind over several frames | `shown after` and `most in a frame` see it, but not whether the picture in between looks right | The same frames, without a second world | A look at it in the game |
| Dropped frames | It counts work, and every pretend page runs at an even 60 frames a second | Unknown | Milliseconds a tick and milliseconds to spare in a frame, on the laptop; frame times logged in real matches |
| A slow computer in the match | Its late packets aren't in a recording | Unknown | When each frame ran, logged in real matches |
| Real connections | The weather is invented, losses in a row included | Unknown | When each packet arrived, logged in real matches |
| Two people who play off each other | Today's recordings have one player each, so the friend only watches, and the player's own page is never wrong | Unknown | F9 reports from co-op matches: they can be packed as they are |
| How a correction looks | It counts how far bodies move, not how the glide looks, nor missiles, walls and effects | Unknown | `scripts/net-smooth.mjs` for the drawing, or more counts |
| How the controls feel | Rounding a hand's input shows only as better numbers | None: a cost | A person playing |
| Rejoining and being dropped | That is netplay.ts, above the session; `dropout` stays under the 2.5 s that drops a player | Unknown | Playing whole pages (`scripts/net-e2e.mjs`) |
| Showing a friend's hits only once they are certain | It counts hits shown and taken back, not how late a hit shows | About 80 % fewer hits taken back over 200 ms, but every one of a friend's hits shows about 0.1 s late, 0.2 to 0.3 s on the worst line | A count of how late hits show; and Magne's choice, as it changes how a fight looks |
| Quiet stretches, where play goes on without a silent friend | The recordings' own builds are older than the rule, and the scorer doesn't turn it on | Unknown | Recordings from newer builds |
| Old packets that a line re-sends | The pretend lines only lose them | Small | A line that hands them over late |
| Data sent | Counted (`sent` in `--json`) but not judged | Small | A real line that is nearly full |
