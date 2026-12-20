# Sound effects

## Reviewing a spell sound

1. Pick a single event and check the existing Lab notes, animation timing and the next audible event. Export the current sound before changing it.
2. Try several directions using the seeded synth, bank clips or ElevenLabs. Listen to the isolated cue and discard obvious misses. Compare the survivors at game gain, including a larger rune count and repeated plays.
3. Refine the strongest take. Bring one recommendation and a short before/after clip to review. Keep alternate takes only when they offer a meaningful choice. Use the Sound Lab for timing against the visuals.

From `game/`, rebuild the gallery after each edit and export to a fresh filename in an existing directory. The preview uses headless Chrome, the gallery's hall mix and ffmpeg. It renders the spell recipe in isolation, without later simulation events like turret fire. It uses the checked-in kits, so local Lab overrides need a separate listen.

```sh
npm run sound-gallery
node scripts/spell-preview.mjs sigil,cold/force ../.reference/turret.wav
```

For the turret, open `?lab=sigil#practice`, choose **Turret spawn** and play **Just the spawn**. The plinth draws over 230 ms and the obelisk rises from 190 to 400 ms. Only the spawn uses these layers.

## From tools/CLAUDE.md

sound effects from ElevenLabs. `elevenlabs.mjs` calls its signed-in CLI, spends credits (capped at 300 calls a day; the plan has 10k credits a month and can move to 121k when they run low) and writes clips to the gitignored `.reference` folder; the JSON files hold each batch's prompts. Paid calls wait for a description the user has approved.
