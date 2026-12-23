// scratch, not committed: node storm-time.mjs [--soft]
process.env.PREVIEW_PORT = '4431';
const soft = process.argv.includes('--soft'), { ROOT, launchChrome, startPreview } = await import('./serve.mjs');
const stop = await startPreview();
const b = await launchChrome({ headless: true, args: soft ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
console.log('own Chrome, process', b.process()?.pid);
try {
  const p = await b.newPage(); await p.setViewport({ width: 1920, height: 1080 });
  await p.goto(ROOT + '?shot=harbor-over&at=harbor&cam=30&local=0', { timeout: 120000 });
  await p.waitForFunction(() => window.wizardSim?.view?.ready && !window.wizardSim.view.busy && window.wizardSim.view.stormSea?.ready && !window.wizardSim.view.stormSea.toUpload.length, { timeout: 400000, polling: 500 });
  const out = await p.evaluate(async (n, rounds) => {
    const { view, world: w, gpu } = window.wizardSim, draw = view.draw.bind(view), sea = view.stormSea, gl = view.renderer.getContext(), px = new Uint8Array(4), o = sea.x0 + 181, q = sea.y0 + 22; view.draw = () => {};
    const e = gl.getExtension('WEBGL_debug_renderer_info'), res = { card: e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL), size: [view.canvas.width, view.canvas.height] };
    for (const [name, x, y, cam] of [['by the broken road, half sea', -24, 56, 30], ['the outer quay', 4, 57, 30], ['pulled out', -40, 54, 82]]) {
      const t = { storm: [], today: [] }; view.camera.viewH = cam;
      for (let s = 0; s < 2; s++) { w.bodies.x[s] = o + x + s * 2; w.bodies.y[s] = q + y; }
      for (let r = 0; r < rounds; r++) for (const k of ['storm', 'today']) { sea.ready = k === 'storm';
        for (let i = 0; i < n + 4; i++) { w.clock[0] += 1; view.camera.follow([{ x: o + x, y: q + y }], 9); const a = performance.now(); draw(w, 0, performance.now()); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) t[k].push(performance.now() - a); }
        await new Promise((ok) => setTimeout(ok, 0)); }
      const med = (v) => v.sort((a, b) => a - b)[v.length >> 1].toFixed(2), low = (v) => v[v.length >> 3].toFixed(2);
      res[name] = { storm: med(t.storm), today: med(t.today), stormLow: low(t.storm), todayLow: low(t.today) };
    }
    return res; }, soft ? 2 : 30, soft ? 1 : 6);
  console.log(JSON.stringify(out, null, 1));
} finally { await b.close(); (typeof stop === 'function' ? stop : stop?.kill?.bind(stop))?.(); }
process.exit(0);
