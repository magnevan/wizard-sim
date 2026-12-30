---
name: playtest
description: Have a fresh agent play a stretch of the game cold, with only the picture and real inputs, and report where a new player gets lost, confused or delighted. Use when the user asks for a playtest, or when a stretch is playable and nobody has seen it fresh.
---

# Cold playtest

A player agent that has never seen the design plays through `game/scripts/playtest.mjs`: it says what it thinks, sends mouse and key events, and gets back pictures. The game stands still between its moves. You know the design, so you don't play; you prepare, then check what it says.

First run and what it taught: `docs/explorations/2026-12-22-cold-playtest.md`.

## 1. Choose the stretch

- Read what the stretch is meant to do (its design record, `docs/current-state/rooms-opening.md` or the page for its place), so you can compare later. Write down in three lines what a player should understand, do and feel.
- Start from `?at=` checkpoints (`packages/sim/src/modes.ts`). **Start earlier than the part you ask about**, so the player walks into it as players do. A checkpoint drops them facing a place with no memory of the way in: in the first run the player walked back up the road they had supposedly come down.
- Plan about 100 to 220 moves a player: 10 to 16 minutes of play, half an hour of waiting. A longer stretch is two players, the second starting where the first ended.
- Two players on the same stretch tell a real problem from one player's quirk. Use two when the answer will decide a rebuild.

## 2. Start the game

From `game/`, on the build you mean to test (say which commit in the report):

```sh
npm run build
node scripts/playtest.mjs serve --dir /tmp/player --log /tmp/playtest-log --query "at=infirmary" > /tmp/playtest.out 2>&1 &
```

It is ready when the output says `ready` (one to three minutes in a cloud container). `/tmp/player` is all the player may see. The log folder is yours: `moves.jsonl` (what it thought, pressed and was shown; where the wizard really was, health) and every picture at full size. Two players at once need their own `--dir` and `--log`, and `PLAYTEST_PORT` and `PREVIEW_PORT` set. Stop with `node scripts/playtest.mjs stop` (with the same `PLAYTEST_PORT` for the second). It needs python3 with Pillow.

To begin in the middle of a land's story, pass `--setup <file.js>`: it runs once the game stands still, with `game` as the page's `wizardSim` (its `world`, `mode`), and sets what an earlier player would have done. Put the wizard more than 34 u from any people first, or those never appear.

Make two or three moves yourself and look at a picture, then restart it, so the player begins clean.

## 3. Brief the player

Copy `player-brief.md` from this folder and fill in the three marked parts:
- **Folder:** the `--dir` this player's game was started with (four places).
- **What you already know:** only what the game has shown and taught by this point, with the real spoken lines. At the very start of the game this is nothing but "you have just started it". Never name a goal, a place or a person ahead of the player.
- **How long.**

Start it as an agent of type `Explore` with `model: "opus"` (it needs the vision). That type isn't given `CLAUDE.md`. It is still given the project's recent chat, so the user's own notes about a stretch may reach it. The brief tells it to leave them out and to say what it saw; repeat that in your report. **Don't discuss the stretch's faults in the brief.**

Don't answer it, help it or stop it when it gets lost. Being lost is the result.

## 4. Check before you report

The player reports what it saw, and it can be wrong about why. For each claim you mean to pass on:
- open the picture for that turn, and the moments under it;
- find the cause in the code, or reproduce it with a sim probe (`npm run probe`);
- ask whether it comes from the method instead (the list below), from the starting point, or from something known to be unbuilt.

Drop what doesn't hold and say so. In the first run "goblins nothing can hit" was a crate in the way.

## 5. Report

- To the user: what to fix, ranked by what it cost the player (time lost, would they have quit), one still each on one numbered sheet, then what worked. Say which findings two players shared.
- The record: `docs/explorations/YYYY-MM-DD-cold-playtest-<stretch>.md`, with its row in the index.
- One issue per confirmed problem (the `file` skill), and tell the thread that owns the stretch. Don't fix things as part of the playtest.

## What this can and can't tell

| Trust it on | Don't trust it on |
|---|---|
| Where to go and why, and how long it stayed lost | How a fight feels: time stops while it thinks, and it can't dodge by reflex |
| What a prompt or line was taken to mean | Whether a warning is long enough to react to |
| Whether a hit, a cut or a press visibly did anything | Anything carried by sound: it plays silent |
| Who seems to be speaking, what a thing looks like it is for | Missed captions: it is handed the words as text |
| Things that block, snag or let you through | Boredom: it is more patient than a person |

A person still has to play it. This finds what they shouldn't have to.
