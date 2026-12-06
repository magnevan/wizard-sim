# VFX loop

The prompts for the agents that iterate a spell effect before the user sees it. The loop itself is in [the VFX workflow](../../docs/vfx-workflow.md#5-iterating-without-the-user-the-judged-loop).

**Keep briefs short.** Give an agent what the user wants, what already works, and what was rejected. Then let it work as an artist. A long list of rules dilutes the user's own words, and an agent follows rules to the letter even where they don't fit. Add a line to a brief only when this effect needs it.

**Who does what.** The builder is one agent per effect. The judge is a fresh agent for every call, and it never sees earlier verdicts. The critic suggests changes. The advisor is called once, at a stall. Claude does the builder, critic and per-round judge. The advisor is a Claude subagent on Fable (`model: "fable"`), the strongest model for a new approach. Codex gives the outside view, on a cheap model, because its credits are limited: the judge of the first three candidates and the final check before the user. When either model is out of quota, the other stands in; note that in the record.

**Calling Codex:**

```bash
tools/vfx-loop/codex.sh [-m model] [-e effort] <prompt.txt> <answer.md> [images...]
```

It runs read-only from the repo root, so a prompt can name code paths for Codex to read. It adds the "text only, don't edit" line itself, writes the answer to `<answer.md>` with a log beside it, and stops after 15 minutes. It exits 3 when Codex is out of quota: use a fresh Claude subagent instead. Codex credits are limited, so the default is the cheaper `gpt-6.1-terra` at medium effort ("efficient... excels at visual understanding"): judging is easier than inventing. Pass `-m` and `-e` to try another model or effort. Models are listed in `~/.codex/models_cache.json`. A short test answer took 15 s. Claude judges need no script: give a fresh subagent the judge prompt and the frame paths.

**The evidence** a judge gets comes from `fx-sheet` (`game/packages/client/src/view3d/fx/CLAUDE.md`): `--pack` for the game view, the close view and a clip; `--clip` or several `t=` moments 1/30 s apart for a motion strip.

## The brief (builder)

```text
Think like an expert real-time VFX artist on a stylised top-down 3D game. Before writing code, decide how you would make this effect: what sells the material, which layers it has, how it moves and over what timing, what reads at the game camera, and what you would leave out. Write that plan in a few lines, then build it.

THE EFFECT: <the spell, its lab recipe, what it does in the sim. Sizes, shapes and timing come from the sim and don't change.>
WHAT THE USER WANTS: <their words verbatim, including earlier ones found by searching the repo, each with its source>
START FROM: <the element's card (docs/systems/spell-look.md), the kept effects to reuse (files), the concept panel and its motion line, any references>
ALREADY REJECTED: <what the user turned down for this effect, verbatim; leave out if none>
DON'T TOUCH: kept effects. If shared code changes, check the kept ones stay pixel-identical, or put the change behind a knob that's off.

HOW: first three structurally different candidates (different techniques or silhouettes, not different settings) behind a knob `3d.<part>.mode`, so that one render shows all three. Then refine the winner with the judge. Draft rules apply (docs/vfx-workflow.md, Draft and promote); see game/packages/client/src/view3d/fx/CLAUDE.md for fx-sheet. Save frames at each step and name them in your notes, so the coordinator can show them to the user.
RETURN: the plan, what each candidate is, the verdicts, the final mode, the files changed, open problems.
```

## The judge

```text
Do not edit files. Answer in text only.

Look at these as an expert real-time VFX artist and as the game's art director. Judge each version on its own, against an absolute bar, not against earlier versions.

THE EFFECT: <one paragraph: what it is and what it does>
WHAT THE USER WANTS: <their words verbatim>
REFERENCE: <frames of an accepted effect and what the user said about it>
THE IMAGES: <each file and what it shows: the game camera (view 14), close up, strips 1/30 s apart, clips>
CHECKS: <three to five pass/fail items, each from one of the user's quotes>

For each version:
1. terrible / weak / ok / good at the game camera, with one line why.
2. Does it look like what the user described? Yes, partly or no, and why.
3. Pass or fail on each check, a few words each.
4. The single biggest problem.
Compare consecutive frames before saying something doesn't move. If you can't tell from the frames, say so instead of guessing.
```

## The critic

```text
As an expert real-time VFX artist, read the judge's verdict, look at the frames and read the code (<paths>). Name up to three changes, ranked, that would bring this closest to what the user wants. Structural changes are welcome. For each, say what to change in the code and what it fixes on screen. Don't grade it.
```

## The advisor (once, at a stall; a Fable subagent)

```text
As an expert real-time VFX artist: this effect has stalled. Its biggest problem has come back: <the judge's words>. Tried so far: <each approach and its verdict>. Propose ONE different approach, not tweaks: how you would build it (layers, silhouette, motion and timing, colours on the pale floor) and its main risks.
```

## The record

`docs/reference/spell-critiques/YYYY-MM-DD-<effect>.md`: the brief, each version with its verdict (quoted short), what changed between rounds, and the result. A record is for the next agent on a similar effect, so lead with what worked and what didn't.
