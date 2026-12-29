# Motion check

Finds what is wrong with a move before the user has to. A row of stills hides motion: a snap, a slow blow or a blade that lands flat looks fine in each picture. So this measures the clip and draws it in a way that shows movement.

```
node tools/motion-check/check.mjs goblin-piper attack0 --out /tmp/motion   # a model in the game, or a path to any .glb on Meshy's skeleton
node tools/motion-check/check.mjs new.glb swing --hit 0.75 --kind blow     # a clip the game doesn't know yet
node tools/motion-check/check.mjs --all                                    # every model in the game, numbers only (10 s; CI runs it)
node --test tools/motion-check/faults.test.mjs                             # does it still find planted faults (5 s; CI runs it)
```

## Before you show a move to the user

1. **Write what it means** in one line, before you look: what is held and where, what touches what, when it lands. Attacks that aren't a blow get their `kind` in `moves.json` (`push`, `throw`, `shot`, `act`), and any move whose sense isn't plain from its name gets a `means`; the check prints it above its findings.
2. **Run the check.** Fix each `FLAG`. If one is meant, add it to `known.json` with the reason and its value (`worst`). `--all` fails on a finding that isn't there or has grown past that value, and on an entry nothing flags any more.
3. **Read the facts** under the flags: which hand holds what and for how long, how near the tool comes to the face, when the blow is wound up, fastest and lands.
4. **Look at both pictures** of each new move, and describe what the body does before you compare it with the line from step 1. `-strip.jpg`: the whole move from the side and from the game's angle, the hit frame by frame from the side and the front, head and hands close up. `-paths.jpg`: the path of each hand, foot and tool with a dot every 1/30 s (wide gaps are speed, a clump is a stop), and the speed over time.
5. For a new character, or a move the user turned down before, have a fresh Opus reader do step 4 with only the pictures and the line from step 1. Don't tell the reader what you suspect.

## What it flags

| Flag | Means |
|---|---|
| `snap` | a hand, head or tool goes from still to fast within 1/30 s |
| `seam` | a loop starts over from another pose than it ended in |
| `slow` | a blow with no force, or too long from the wind-up's top to the hit |
| `flat` | a blade lands on its side |
| `wave` | a long tool swings about in a walk or run |
| `grip` | a held thing hangs away from the palm |
| `slide`, `sink`, `float` | feet drift, the body goes under the ground or hangs over it |

The limits are in `measure.mjs`, each with its reason.

## What it was tried on

**The user's own verdicts** (2026-12-25 and 26, the exact versions seen). The numbers find the fire pot that snapped (1.7 to 15.6 h/s in 0.03 s), the knight's flat sword (51° off, 1° once fixed), the skeleton's waving pitchfork, and the slow brute, knight and bruiser. They pass the versions the user accepted, but for one: the wheel bearer's old shove, 0.22 h into the ground, which nobody had remarked on. The limits were set with these in view, so this shows they fit, not that they will catch the next one.

**Curved blades** (2026-12-26). At first the check took a blade's widest direction for its edge. A hook's or a sickle's outer half is widest along the haft, so it called the hooded goblin's three good blows flat. It now asks how far the blade leaves its own plane, which also lets a stab pass, and the old soldier's strike has its real hit in `moves.json` instead of a guessed one.

**Faults planted in the game's own moves** (every attack and walk, on 2026-12-26; `faults.test.mjs` keeps a few of them). Found: seam 35 of 35, float 35 of 35, sink 20 of 20, slide 20 of 20, slip 15 of 16, snap 25 of 29, slow 15 of 20, flat 9 of the 10 on something with an edge (with the first measure of flat, before the curved blades above were put right).

**Readers without the numbers' answers.** Four fresh Opus readers judged ten moves, each once clean and once with a planted fault: 6 of 10 found on a plain film strip, 7 of 10 on these sheets, with 1 and 3 clean moves called faulty (those three name clipping that seems to be there). The sheets help a little; the measurements do most of the work.

## What it doesn't catch

- **Animals.** It measures a person's hands, head and hips, so a model on four legs isn't measured at all (`UNMEASURED` in `check.mjs`; `--all` names them). Judge its moves by steps 1, 4 and 5 on a strip.
- **Sense.** The horn beside the cheek, the drummer with no sticks and the crossbow nobody works had no wrong number. Only steps 1, 4 and 5 can catch those.
- **Taste.** Weight, character, whether it is dull.
- **Blows nobody named.** Force, timing and blade are checked only for a model's listed attacks and what `moves.json` calls a `blow`. The sergeant's smash, thrust and shove aren't: the game plays them at its own speeds (`view3d/bout.ts`).
- **What the game does with a clip:** blends, turning, speed changes, poses made in code (the wizard's among them). Look at those in the game.
- **Clipping** of a tool through the body, except how near it comes to the face. A tool held backwards, and a body that stands stiff while the arms work, are not measured either.

An agent started in this project gets the project's notes, the user's verdicts among them. To try the sheets on readers, use faults the notes don't mention (`faults.js`).
