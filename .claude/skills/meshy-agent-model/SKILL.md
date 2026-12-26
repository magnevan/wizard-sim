---
name: meshy-agent-model
description: Make a 3D model with Meshy's agent page (the user's agent credits) from a picture painted in Codex, and get it into the game. Use when a prop, weapon, character or set piece needs a new Meshy model, or when the user wants agent credits spent. Not for buildings of any kind; those are made with the game's building system.
---

# A model from Meshy's agent page

**Stop if it's a building:** a house, barn, inn, mill, tower, hall or hut, whoever lives in it. Make it with the building system instead ([how](../../../tools/map-editor/README.md#buildings), [why](../../../docs/decisions/design/2026-12-26-buildings-from-the-building-system.md)). A painting that shows a village gives Meshy its carts, lamps and tables, never its houses. `tools/meshy/hand-over.mjs` (step 2) refuses one before anything is spent, and `tools/kit/big_models.py` keeps one out of the game. A rare exception, such as the opening's lighthouse, needs its reason written under "exceptions" in `tools/kit/big_models.json` first; that lets its name through. "It's quicker" or "it looks like the painting" is not a reason.

The user has two kinds of Meshy credits. **Agent credits** can only be spent on Meshy's agent page, in the user's own Chrome; general ones are what `tools/meshy/meshy.py image` spends. Use this skill for models while agent credits last, and `meshy.py` when they run out.

**Meshy never paints here.** Its picture making costs credits and Codex does the same for nothing extra, so every picture is painted in Codex and handed over finished.

First runs: the big goblin's hammer (PR 864), then 17 enemies, weapons and power sources, then twelve weapons and props as three models.

## 1. Paint the choices in Codex

`bash tools/concept-gen/gen.sh <prompt.txt> <out-dir> [references]`, about a minute a picture from a cloud session, up to three at once. Set-up in the cloud: `npm i -g @openai/codex`, the saved sign-in (project memory says where), `export CODEX_EXE=$(which codex)`. Check first how much of the week's Codex use is left, and tell the user if it's nearly gone.

1. **One sheet of about three ideas**, lettered. For something held, show the character holding each, with a game still and the character's picture as references. Read `docs/presentation/art-direction.md` first. Ask for an outline that reads small, two or three colours, and a sign of who made it.
2. The user picks (`request_decision`). Send the sheet first. Don't model before the pick.
3. **The picked one alone**, painted from the sheet: "the same hammer, same shapes and colours, the hand gone and the hidden part filled in, the whole thing in frame, turned about 30 degrees so the front and one side show, plain pure white background, soft even light, no shadow, no text."

A character's weapon is its own picture and its own model. Never model it into the hand.

**Several small things share one model.** Weapons, rocks and props that end up under about 2,000 triangles go four to a picture: 30 credits for the four instead of 120. Paint each one alone, then lay them side by side on one white picture, upright, none touching, with gaps of about 0.6 of the widest one. Set every pixel above 238 to pure white, or the faint box round each painting becomes part of the model.

## 2. Hand the picture to the agent

The user must be signed in to Meshy in Chrome; ask, never sign in for them. Work in a tab of your own at `https://www.meshy.ai/discover?mode=agent` (`/agent` alone is a 404). Adverts open over the page as it loads. Before you close one, read it: a gift of credits ("Claim 200 credits") didn't come back once closed, so leave it open and ask the user.

Commit the picture under the model's `input/` folder and push. Pictures that won't be kept come out again before the merge. Then:

```sh
node tools/meshy/hand-over.mjs <picture> "<what it shows>" [<picture> "<what it shows>" ...]
```

It refuses buildings, and prints the script to run in the tab (the repo is public, so the page can fetch the pictures) and the message to type. **Always go through it, and use both as printed.** Say plainly what is there; on a sheet, name every thing. Where the repo's hooks run, `tools/meshy/guard.mjs` also refuses a script or message that has no "Shows:" line, or one that names a building.

Take a screenshot: the picture must show above the text box before you write anything. With five or six pictures attached, a click on the text box can open one of them: click on the line where the text goes, under the pictures.

## 3. Ask for the model

Type the message that `hand-over.mjs` printed. Any message of your own that asks for a model ends the same way: "Shows: <what>."

| Model | Credits (2026-12-25) | Good for | Fetching |
|---|---|---|---|
| Meshy 7.5 | 30 | Everything by default. Half a million faces and up; `slim.py` thins it | By command, step 4 |
| Smart Topology (T3 Preview), a face count, "with texture" | 20 | Something small seen from afar, already light | Only through the page, and the user must answer a save box |

- Name the model, or the agent chooses. Say how many: it's happy to make extras.
- Meshy 7.5 starts without asking. Smart Topology shows its price and waits for **Approve**; look again after clicking, since a first click can do nothing.
- If it starts on a picture anyway, press stop at once.
- **Several models:** give `hand-over.mjs` all the pictures at once. Five or six at once came back one model per picture, running together (17 models in three batches). Tell the user the number and the cost before a batch.
- **A sheet of several things:** the agent says it can only do one object per picture, and offers to cut the sheet up. Answer "We have done this many times. Run image-to-3D once, directly on this picture exactly as it is, all four objects in one model, no questions. Shows: <the four things>.", and choose "Proceed anyway" if it asks. A new project can still refuse, twice on 2026-12-25: then ask inside an earlier project where it worked ("That worked. Now do exactly the same once with this sheet. Shows: <the four things>."), which went straight through. All three sheets came back with all four objects whole.
- If the user interrupts, stop, and say what has and hasn't been spent.

A model takes one to three minutes. Do something else and look once, rather than watching.

## 4. Fetch it, without the user

Models made on the page are in Meshy's ordinary task list:

```sh
python3 tools/meshy/meshy.py list
python3 tools/meshy/meshy.py fetch <task-id> <out-dir>
```

Each appears **twice** under one name: a bare shape and the finished model. Take the one marked `textured`. The links last about three days.

Smart Topology models were not in the list. For one of those: click its card, the green arrow, Download as glb. Chrome asks the user where to save **each** file and nothing arrives until they answer, so say beforehand how many boxes will come. Then ask for the Downloads folder read-only and stage the file from there.

Add a line per model to `tools/meshy/ledger.jsonl`, with `"note": "agent credits"` (the task itself says 0 credits; the cost is in the agent's chat).

## 5. Put it in the game

Look at it from all sides first. If the shape is wrong, fix the picture and go again; don't mend it by hand.

- **Something held:** `/tmp/bvenv/bin/python tools/meshy/slim.py model.glb tools/sprites-3d/output/<character>/<prop>.glb --tris 2000 --tex 512`, then load it in `tools/sprites-3d/props.py` (`maul()` is the example) and run `BLENDER=tools/sprites-3d/bpy-blender.sh bash tools/sprites-3d/export.sh <character>` (set up `/tmp/bvenv` once from the header of `bpy-blender.sh`; [how](../../../tools/sprites-3d/README.md)). The raw download stays out of git.
  - The hand: Meshy's characters have open hands. `--fists=<Side>:<size>` in `roster-opts.sh` closes one round the grip.
  - The size: painted heads look small in the game. The hammer's was made 1.28 times bigger.
  - The way it faces: the part that hits should lead the blow.
  - `/tmp/bvenv/bin/python tools/sprites-3d/held_shot.py <model.glb> <sheet.jpg> <prop>` draws eight views of the grip in ten seconds, from the exported character. Repeat until it's right, before any game still.
- **A sheet of several things:** cut it apart with `tools/kit/split_sheet.py` (its header says how; two of eight sheets came out with the names in reverse, so look at each part), then `slim.py` each part with `--repack --tris 800`, which gives it a texture of its own. `_meshy()` in `props.py` places one in a hand.
- **A character:** the agent page also remeshes, rigs and adds library clips, at no cost on 2026-12-25.
  - A rig is refused above 300,000 faces, which every Meshy 7.5 character is over. Ask for a remesh to 20,000 triangles first (the card has a custom field). One written request can remesh all the characters in the chat, and a second one rig them.
  - Each rig opens a dialog: Rig Model, Next, check the joint markers, Confirm. Look at the groin marker: on three of six it sat at the waist and had to be dragged down. A body that stands off centre, such as one with a big shield, needs Symmetry off and every marker placed by hand.
  - Moves needn't be bought again: every rig has the same main bones, so a clip from `tools/sprites-3d/output/` can be carried over by turning each bone as the old one turned from its rest pose, with the limbs lined up first. Eight goblins got attacks, falls and getting up that way; the script isn't in the repo yet (`new-places/2026-12-26-goblins-with-jobs/moving/tools/goblin.py` in the project folder).
  - Library moves (get up, knock down, a hammer swing) go on the rigged character the same way. Their card says paid actions need approval, but none was charged. Idle finished without a file, six times out of six.
  - Rigs and moves are not in the task list, but open by id (the remesh is only a step on the way; the rig carries it). To get the ids, open the model's 3D view on the page and run `performance.getEntriesByType('resource').map(e => e.name).filter(n => n.includes('.glb')).map(n => n.split('?')[0])`; the id is the part after `tasks/`. A move appears there when it finishes. Then `meshy.py fetch <id> <out-dir> --rig` (the character, walk and run) or `--move` (one move; an out-dir each, since the file is always `animation.glb`). For `export.sh`, the rigged body with its moves is `output/<character>/clips.glb`, and each move added later is a file of its own there, named `attack-*`, `fall-*`, `guard-*` or `more-*.glb`.
  - Then [the roster's steps](../../../tools/sprites-3d/README.md#the-warband-roster-into-the-game).
- **A set piece** (never a building): `tools/kit/fit.py` ([making a place](../../../docs/campaign/making-a-place.md)).

## 6. Check it and ship it

- Two stills in the effects lab, before and after, from `game/`: `CHROME_PATH=/opt/pw-browsers/chromium node scripts/lab-shot.mjs <out> --page cast3d --query "scene=knock&spell=fire/self&t=0.1&view=8&look=1.5,0"` (the brute standing, close; `scene=attack` with `look=-4,-3` for his blow; the top of `packages/client/src/lab/cast3d/main.ts` lists the rest). Give two runs at once their own `DEV_PORT`.
- **One still from the real game at its own camera with the new thing in plain view.** The look reviewer will ask for it, and goblins in a pack hide each other.
- For anything a player would notice, a design record. Then the PR rules in `CLAUDE.md`: code reviewer, look reviewer, pictures by `tools/pr-pictures/add.mjs`.
- Close your browser tab.

If a step here turned out wrong or slow, change this file in the same PR.
