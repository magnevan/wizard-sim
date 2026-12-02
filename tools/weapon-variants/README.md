# Elemental Arms

Elemental Arms: every weapon and infusion the rules allow, with concepts.

## Feedback (artifact db)

Elemental Arms, every weapon and infusion the rules allow (`enumerate.mjs` writes `variants.json` from the game's rules), with Codex concepts per variant (`prompts.mjs` writes the prompts, `slice.py` cuts the sheets into `img/`; `explorations/2026-11-21-elemental-weapons.md`). Marks in its db collection `ratings`: `v-<weapon>--<extras>` (e.g. `v-ice-bow--cold-lightning`, `v-frost-spear--pure`) {mark: keep/maybe/no, note}, and `general` {note}. Round 2 (the infusions in the game: `img/ingame-<weapon>.png` were rendered through the VFX Lab, by an `ingame.mjs` script retired with it on 2026-11-30): `v-r2-<weapon>` (e.g. `v-r2-stone-maul`) {mark: keep/maybe/no, note}.
