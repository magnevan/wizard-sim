# client/src/net (guidance for Claude)

- **Client async:** after every `await` in `net/` and in asset loads, re-check that the match, session or load ticket is still current before acting; every `bus.on` is unsubscribed or gated on "still current". Each reset path bumps the ticket. (From the 2026-11-12 audit.)
- After a change here, run `npm run check:net` (and `check:webrtc` for the WebRTC bus); both run on the real GPU.
