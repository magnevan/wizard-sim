# client/src/net (guidance for Claude)

- **Client async:** after every `await` in `net/` and in asset loads, re-check that the match, session or load ticket is still current before acting; every `bus.on` is unsubscribed or gated on "still current". Each reset path bumps the ticket.
- After a change here, run `npm run check:net` (and `check:webrtc` for the WebRTC bus); both run on the real GPU. `npm run check:net:headless` is the same two-page check with the 3D view never drawn (`?norender=1`): no GPU, runs on software GL in about a minute; every PR runs it in CI (`.github/workflows/net-check.yml`).
