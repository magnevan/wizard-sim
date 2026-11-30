# Infusion Moment

The review page for the infusion: a ball of an element's light that leaves its source and strikes a wizard when they gain that element (later reused, smaller, for power-ups). Published at https://claude.ai/artifact/XCW1GNdL6dqsjtQKEDrmLa. Exploration: [2026-11-30-infusion-moment](../../docs/explorations/2026-11-30-infusion-moment.md).

One `index.html`, plain Canvas2D in the game's 3/4 view, with WebAudio sounds synthesised on a click (placeholders for the real sounds). Five takes (`TAKES` in the script), each a timeline of beats; the bar switches the element, the size (element or power-up) and each layer of the hit (hitstop, slow-mo, flash, shake, rune to HUD, sound) and the speed.

Feedback lives in its db:
- `ratings`: `inf-<take>` (`inf-comet`, `inf-pull`, `inf-tether`, `inf-ascend`, `inf-volley`): {mark: keep/maybe/no, note, at}.
- `answers`: `q-1-world` {choice: cosmetic/hold/pause}, `q-2-source` {choice: place/person/mix}, `q-3-coop` {choice: each/split/stagger}, `q-4-powerup` {choice: small/other/none}, `general`; each also {note, at}.

Publish: `index.html` alone, with `capabilities: {db: {}}` (the Artifact tool keeps it on a redeploy).
