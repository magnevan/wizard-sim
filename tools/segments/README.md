# Segment working documents

One artifact per campaign segment, for whichever beats are being worked on now. The process it serves is `docs/campaign/README.md`.

Each folder is `NN-name/`:
- `index.html`: the layout. Copy it unchanged for a new segment.
- `segment.js`: everything specific to the segment. The beats being worked on live here and nowhere else.

The page runs top to bottom: stage tracker, what's waiting on whom, the pressure strip, one chapter per place (beats, map, settled, to solve), rules of scale, what it needs, and what's parked.

Publish with `files: { "segment.js": ".../segment.js" }` and `capabilities: { db: {} }` on first publish. A later publish to the same `url` keeps the db.

**Rounds.** Note boxes use ids starting `r<round>-`. After folding a round's notes into `segment.js` and the decisions log, raise `round`, so the boxes start empty. Earlier notes stay in the db. Marks (`map-*`, `job-*`) carry over between rounds.

## Feedback (artifact db)

one working document per campaign segment, as an artifact. Each folder has a shared-layout `index.html` and its content in `segment.js`; see `tools/segments/README.md`. `01-opening/` is the opening, beats 1 to 7, and is where those beats are kept. Marks are in its db collection `ratings` (`map-*`, `job-*`; a job is bought only when marked `approve`). Notes are per round (the round is `round:` in `segment.js`, currently 5, so `r5-*`) in `answers` and `ratings`. Concepts (`concepts` in `segment.js`) are marked `concept-<id>` in `ratings` ({mark: go/rework/wrong}) with notes `r5-concept-<id>`, and their questions answered as `r5-<question id>` in `answers`: `weapons` (`weapons-focus`, `weapons-open`, `weapons-briefing`, 2026-11-22) and `walks` (`walks-fights`); the archived `academy` concept's ids were `academy-court`, `academy-route`, `academy-build` (never answered). The `board` at the top (stop × stage) is the segment's status; update it with any change to the segment.
