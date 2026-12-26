# 06: added elements

1. **Question:** does a weapon, a held shield or a glyph read well when its added elements glow from inside it (veins, a rune for Arcane, a glyph's frame) while the leading element keeps the shape and the material? Turning, swinging and blocking, close up and from the game's height.
2. **Run:** `npm install` in `game/`, then `node prototypes/06-added-elements/serve.mjs` and open http://localhost:5206. Pick what to conjure, the leading element and up to three more; drag to turn. It draws the game's own code, so it shows whatever the game does. `serve.mjs build` writes `dist/`, the page as an artifact takes it; `film.mjs` makes stills while the server runs. Published: [Added elements glow from inside](https://claude.ai/artifact/J7ApMXxWQG5aLQNYvfQXoM).
3. **Findings:** the direction was picked by the user from paintings (2026-12-26, [record](../../docs/decisions/design/2026-12-26-added-elements-glow-from-inside.md)). No verdict on the built version yet.
