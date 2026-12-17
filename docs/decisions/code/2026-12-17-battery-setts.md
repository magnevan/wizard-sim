---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Battery setts: a tone per sett, moss and weeds in the joints, warmer lit glyphs

**Context.** The B-11 repaint (`astra/2026-12-17/B-11-pair.jpg`) keeps the battery court's dark setts, but gives each sett its own warm or cool tone, puts moss and small weeds in the joints, and makes the glyph lines glow warm. Ours were an even grey sheet, and the lit lines read faint at game camera.

**Decision.** These are rules on the materials. No scene is touched.
- `stone_styles.py` `setts` changes as follows:
  - Palette: warm browns alternate with cool greys (it was six near-identical greys).
  - Tone spread per sett: 0.12 (was 0.07).
  - Look: moss 0.6 (was 0), weeds 0.35 (was 0.2), stain 1.1 (was 1.8), odd stones 0.08.
  - Every scene's layout is re-laid.
- `kit-glyph.ts`: a lit line's fill between its two thin lines is 0.18 (was 0.07), and its halo is 0.38 (was 0.28). This changes every glyph line, the infirmary's green ones included. Dim and dark states scale by the level as before, so the state signal is unchanged.

**Why.** The battery is a fight ground and should stay dark and calm under spell effects. The tone per sett and the joints give it the repaint's life without lifting its value. Weeds at 0.55 read as green confetti at game camera, so they were brought down to 0.35.
