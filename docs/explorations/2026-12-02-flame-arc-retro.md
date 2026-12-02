# Retro: why the Flame arc missed the user's picture (2026-12-02)

The user, after round `combo-14`: "afterwards we should do a retro on why fire ended up so misaligned with my pov". The Flame arc (Lightning's held arc carrying Fire) took three rounds to reach what the user had in mind. `combo-12` was a concept pick and first drafts, `combo-13` was polished through the judged loop to "ok", and `combo-14` was a rebuild. The user kept it: "Looks great! The effect overall is beautiful, and I really like the after image." The thread is [spell-effects-3d](../threads/spell-effects-3d.md); the judge rounds are in [the Flame arc critique](../reference/spell-critiques/2026-12-02-codex-arc-flame.md).

## What happened

| Round | What was built | The user |
|---|---|---|
| combo-12 | Codex concept sheets. I picked "a bolt made of flame" (flames bursting off the bolt's corners) and an agent built it | "concepts looks good"; "Conceptually the direction feels good, definitely needs a lot of polish" |
| combo-13 | The judged loop with phase 1. Painted flame licks won "good", and polish ended at "ok" | Stills: "Fire looks a bit strange". In motion: "only has the single bolt... The flame licks also look really bad... just weird single flames appearing in mid air. I'm expecting something more like this vibe" (golden lightning over a molten sea) "...spraying off something resembling molten metal or... the sparks that fly off when you're grinding metal" |
| combo-14 | Rebuilt as molten golden lightning on the whole bolt, with an amber haze and grinding sparks | Kept |

## Causes

1. **The user's intent was already written down, and the brief didn't use it.** This is the root cause. Three pages already said what the arc should be:
   - [art-direction](../ideas/art-direction.md): "Flame arc: ... It should be plasma-like (sparks, molten steel flying, glowing), not a burning rope with flames only going up."
   - The [Fire concepts](2026-11-25-spell-concepts-fire.md) exploration kept the molten look aside "for the flame arc ('molten steel flying')".
   - The [VFX workflow](../vfx-workflow.md) rubric quotes it under True motion.

   The loop's brief asks for "the user's words verbatim", and I collected only the words from this session. So the concept prompt, the panel pick, the spec ("reads as Fire first", flames and embers) and every judge's checklist all aimed at flames. In combo-14 the user described the same picture again in new words.
2. **One still picture supported two readings.** The user: "I read the sharp lines in the arcs on the concept images to look like material that sprayed out, even if you can't actually see that." I read the same lines as flame licks. "Concepts looks good" was agreement on a picture, not on what it would do in motion, and neither of us said our reading out loud.
3. **The hook drew a single channel.** The carried looks got only Lightning's main channel, not its splits, parallel streaks and forks. One line to dress pushed the builds toward a fat bolt with things stuck on it, and both arcs inherited "mostly just this singular beam". The user: "I also should have noticed the singular beam." It was my hook, and I never compared it with the approved Lightning arc's structure.
4. **The judges checked my spec, not the user's picture.** Phase 1 and every polish judge scored against my checklist, so a build could be rated "good" while it was the wrong idea. The loop guards against bad execution, not against a wrong brief.
5. **Concept stills are weak evidence for spell effects.** The user: "There definitely is pretty big limits to concept images for spell effects, because what works in motion is very different than what works in a still image."

## What worked

- Once the user gave a reference image and named real materials (molten metal, grinding sparks), one rebuild with phase 1 reached a keep.
- Phase 1 helped: the right build won it (golden strands, haze and sparks, over sagging molten ropes and filament bundles).
- Fixing the hook so the arcs share Lightning's whole bolt fixed the "single beam" complaint for both arcs at once, and the pure Lightning arc stayed pixel-identical.

## Proposed changes (the user decides)

These change how effects are made, so they go on the veto list ([making-a-place](../campaign/making-a-place.md) holds the place rules; these would go in [the VFX workflow](../vfx-workflow.md)).

1. **Search for the user's earlier words before any brief.** Grep the repo for the effect's name and its pieces (here "flame arc", "arc", "molten", the element pair), and quote every hit in the brief with its source. The judge's checklist starts from those quotes.
2. **A motion line for each concept pick.** When a concept is approved, both of us write one line on what it does in motion ("sparks spraying off molten metal" against "flames off the bolt's corners"). If the lines differ, we talk before any build. Concept pictures settle colour and material; motion comes from the motion line, references and clips.
3. **Ask for a reference early when the brief is about feel.** One picture or clip the user already likes (here, golden lightning over a molten sea) did more than three rounds. When the user hasn't given one, ask for it with the concepts.
4. **Build on the approved parent's structure.** A combination's carrier (here Lightning's arc) is checked line for line against its approved look before the carried element dresses it. A structural gap like the single channel is a bug in the hook, not a look.
5. **One judge item checks the user's own words.** Besides the spec's checklist, the judge sees the user's quotes and the reference, and answers "does this match what the user described?"

## Outcome

The user accepted all five: "Sounds reasonable. I don't know how widely I'm able to share reference pictures, but maybe some times. We could maybe search for potentially similar spell effects in other games". So change 3 also searches other games for similar spell effects, to learn from rather than copy. All five are in [the VFX workflow](../vfx-workflow.md): "Before the spec" in section 1, plus the brief and the judge in the loop.
