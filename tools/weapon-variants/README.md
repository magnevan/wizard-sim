# Elemental Arms

Elemental Arms: every weapon and infusion the rules allow, with concepts.

## Feedback (artifact db)

Elemental Arms, every weapon and infusion the rules allow (`enumerate.mjs` writes `variants.json` from the game's rules), with Codex concepts per variant (`prompts.mjs` writes the prompts, `slice.py` cuts the sheets into `img/`; `explorations/2026-11-21-elemental-weapons.md`). Marks in its db collection `ratings`: `v-<weapon>--<extras>` (e.g. `v-ice-bow--cold-lightning`, `v-frost-spear--pure`) {mark: keep/maybe/no, note}, and `general` {note}. Round 2 (the infusions in the game, `ingame.mjs` renders `img/ingame-<weapon>.png` through the VFX Lab): `v-r2-<weapon>` (e.g. `v-r2-stone-maul`) {mark: keep/maybe/no, note}.
