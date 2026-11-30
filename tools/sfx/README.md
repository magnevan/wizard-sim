# Sound effects

Sound effects: ElevenLabs sound effect generation.

## From tools/CLAUDE.md

sound effects from ElevenLabs. `elevenlabs.mjs` calls its signed-in CLI, spends credits (capped at 300 calls a day; the plan has 10k credits a month and can move to 121k when they run low) and writes clips to the gitignored `.reference` folder; the JSON files hold each batch's prompts. Paid calls wait for a description the user has approved.
