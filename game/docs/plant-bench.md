# Plant bench

Part of the [game README](../README.md). Comparing plant render modes.

From `game/`, run `npm run bench:plants -- --cluster bank --modes cards,nearest --shots still,close --time`.
The script starts or reuses Vite. JPEGs, labelled comparisons and timing.json go under `shots/bench/` or `--out <dir>`.
Add `pan,pull,wind,sun,night,walk` to the shot list for 30 fps frames and MP4s (requires ffmpeg).
Use `--size 1920x1200 --shade full` for the defaults. Windows uses hardware by default. Elsewhere pass `--gpu` for hardware.
SwiftShader is useful for pictures only. Timing differences are A minus B in ms, with GPU null when unavailable.

With `npm run dev`, open `/plants.html?cluster=all&split=1&modeB=nearest`. M cycles modes, S cycles shading.
Choose `bank`, `tree`, `shrubs` or `deep` to isolate a cluster, or `a03`: every grown plant in view at the opening's walk point A-03, at the game's camera height, under the opening's light.
Add `?light=game` to put that light (golden sun, clouds, leaf and contact shade, soft shadow) on the other clusters; without it they have the lab's plain light, which costs far less than the game's. Set `?focus=bank&view=8` (any cluster) to close in on one cluster in the group.
Use `?motion=sun&t=2` to freeze a clip, `?walk=1` for the wizard or `?overdraw=1` for additive card coverage.
In the console, `await window.plantBench.measure({modes:['cards','nearest']})` measures whole frames without the split.
Sprite and hybrid currently display cards.
